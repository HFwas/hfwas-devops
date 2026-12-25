#!/usr/bin/env bash
# 宿主机运行 Java 和 Vite。仅 MySQL 使用 Docker，退出保留本地卷。
set -euo pipefail
case "${1:-}" in
  -h|--help)
    echo '用法：./scripts/start-local.sh  （可设置 BACKEND_PORT=18089 FRONTEND_PORT=5173）'
    echo '需要 JDK 21、Maven、Node、npm 和运行中的 Docker。Ctrl+C 停止，保留 hfwas-local-mysql-data 卷。'
    exit 0 ;;
  '') ;;
  *) echo '不支持该参数，请查看 --help' >&2; exit 2 ;;
esac

cd "$(dirname "$0")/.."
# 避开 Compose 占用的 8089。
BACKEND_PORT=${BACKEND_PORT:-18089}
source scripts/common.sh
for tool in java mvn node npm docker curl; do require_cmd "$tool"; done
for port in "$BACKEND_PORT" "$FRONTEND_PORT"; do
  [[ $port =~ ^[1-9][0-9]{0,4}$ ]] && (( port <= 65535 )) || die "端口无效：$port"
  node -e 'require("net").createServer().on("error", () => process.exit(1)).listen(+process.argv[1], "127.0.0.1", function () { this.close() })' "$port" || die "无法监听端口 $port"
done
[[ $BACKEND_PORT != "$FRONTEND_PORT" ]] || die "前后端端口不能相同"
docker info >/dev/null 2>&1 || die "请先启动 Docker（Colima 用户执行 colima start）"

if [[ ! -x frontend/node_modules/.bin/vite || frontend/package-lock.json -nt frontend/node_modules/.package-lock.json ]]; then
  log "安装前端依赖"
  (cd frontend && npm ci --no-audit --no-fund)
fi
log "编译后端并生成运行时类路径"
mvn -B -q -f backend/pom.xml -pl server -am compile \
  org.apache.maven.plugins:maven-dependency-plugin:3.8.1:build-classpath \
  -DincludeScope=runtime -Dmdep.outputFile=target/local-classpath.txt

cleanup() {
  trap - EXIT INT TERM
  log "停止本轮本地服务"
  for pid in "${web_pid:-}" "${api_pid:-}"; do
    if [[ -n $pid ]]; then kill "$pid" 2>/dev/null || true; fi
  done
  wait || true
  if [[ -n ${db_id:-} ]]; then docker stop "$db_id" >/dev/null || true; fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

log "启动独立 MySQL 开发库"
db_id=$(docker run -d --rm --name hfwas-local-mysql \
  -p 127.0.0.1::3306 -v hfwas-local-mysql-data:/var/lib/mysql \
  -e MYSQL_DATABASE=hfwas_local -e MYSQL_RANDOM_ROOT_PASSWORD=yes \
  -e MYSQL_USER=dev -e MYSQL_PASSWORD=local-dev mysql:8.0.40)
db_port=$(docker port "$db_id" 3306/tcp)
db_port=${db_port##*:}
api="http://127.0.0.1:$BACKEND_PORT"
web="http://127.0.0.1:$FRONTEND_PORT"
if [[ -z ${AUTH_ADMIN_PASSWORD:-} ]]; then
  password_file="$HOME/.config/hfwas-devops/local-admin-password"
  if [[ ! -e "$password_file" ]]; then
    (umask 077; mkdir -p "$(dirname "$password_file")"
     node -e 'require("fs").writeFileSync(process.argv[1], require("crypto").randomBytes(24).toString("hex") + "\n", {flag:"wx", mode:0o600})' "$password_file")
  fi
  AUTH_ADMIN_PASSWORD=$(cat "$password_file")
  [[ -n $AUTH_ADMIN_PASSWORD ]] || die "初始密码文件为空"
  log "空库初始账号 admin，密码文件 ${password_file}（已有账号不会重置）"
fi
log "启动后端，日志见 $RUN_DIR/local-backend.log"
(
  cd backend/server
  export AUTH_ADMIN_PASSWORD
  export SPRING_DATASOURCE_URL="jdbc:mysql://127.0.0.1:$db_port/hfwas_local?allowPublicKeyRetrieval=true&useSSL=false&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true&rewriteBatchedStatements=true"
  export SPRING_DATASOURCE_USERNAME=dev SPRING_DATASOURCE_PASSWORD=local-dev
  exec java -cp "target/classes:$(cat target/local-classpath.txt)" com.hfwas.devops.DevopsApplication \
    --server.address=127.0.0.1 --server.port="$BACKEND_PORT" --spring.profiles.active=dev --spring.flyway.enabled=true
) >"$RUN_DIR/local-backend.log" 2>&1 &
api_pid=$!
(
  cd frontend
  unset AUTH_ADMIN_PASSWORD
  export LOCAL_API_TARGET="$api" LOCAL_VITE_PORT="$FRONTEND_PORT"
  exec node node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$FRONTEND_PORT" --strictPort
) >"$RUN_DIR/local-frontend.log" 2>&1 &
web_pid=$!

check_processes() {
  kill -0 "$api_pid" 2>/dev/null || die "后端已退出，请查看 logs/local-backend.log"
  kill -0 "$web_pid" 2>/dev/null || die "前端已退出，请查看 logs/local-frontend.log"
}
probe() { curl --noproxy '*' -fs --max-time 2 "$1"; }
deadline=$((SECONDS + 180))
until [[ $(probe "$api/health/ready") == UP ]] && probe "$web/" >/dev/null && [[ $(probe "$web/api/health/ready") == UP ]]; do
  check_processes
  (( SECONDS < deadline )) || die "启动超时，请查看 logs/local-*.log"
  sleep 1
done
log "前端 $web   后端 $api   按 Ctrl+C 停止"
while true; do check_processes; sleep 2; done
