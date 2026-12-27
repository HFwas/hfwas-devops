import { useRef, useState } from 'react'
import { Bold, Eye, Italic, List, ListOrdered, Quote, Redo2, RemoveFormatting, Strikethrough, Underline, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { renderMarkdown } from '../utils/markdown'

const tools = [
  ['撤销', Undo2, 'undo'], ['重做', Redo2, 'redo'], ['清除格式', RemoveFormatting, 'clear'],
  ['加粗', Bold, '**'], ['斜体', Italic, '*'], ['删除线', Strikethrough, '~~'], ['下划线', Underline, '++'],
  ['无序列表', List, '- '], ['有序列表', ListOrdered, '1. '], ['引用', Quote, '> '],
] as const

export function CreateDescription({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [preview, setPreview] = useState(false)
  function format(mark: string) {
    const el = ref.current!
    el.focus()
    if (mark === 'undo' || mark === 'redo') {
      document.execCommand(mark)
      return
    }
    let start = el.selectionStart
    const end = el.selectionEnd
    const block = mark.endsWith(' ') || mark === 'p' || mark === 'code'
    if (block) start = value.slice(0, start).lastIndexOf('\n') + 1
    const text = value.slice(start, end)
    let next: string
    if (mark === 'clear') {
      next = text.replace(/^(?:#{1,4}|>|-|\d+\.) /gm, '').replace(/(\*\*|~~|\+\+|\*|`+)([\s\S]*?)\1/g, '$2')
    } else if (mark === 'code') {
      next = '```\n' + text + '\n```'
    } else if (block) {
      next = text.split('\n').map((line, i) =>
        (mark === '1. ' ? (i + 1) + '. ' : mark === 'p' ? '' : mark) + line.replace(/^(?:#{1,4}|>|-|\d+\.) /, '')
      ).join('\n')
    } else next = mark + text + mark
    el.setSelectionRange(start, end)
    // Native insertText keeps toolbar edits in the textarea undo stack.
    if (!document.execCommand('insertText', false, next)) {
      el.setRangeText(next, start, end, 'end')
      onChange(el.value)
    }
    if (!text && !block && mark !== 'clear') el.setSelectionRange(start + mark.length, start + mark.length)
  }
  return <>
    <div className="mx-1 mt-4 flex flex-wrap items-center gap-1 border-b py-1" role="toolbar" aria-label="描述格式">
      {tools.map(([name, Icon, mark], i) => <div key={name} className="flex items-center">
        {i === 3 && <select aria-label="段落" disabled={preview} className="mx-2 border-x bg-background px-2 text-sm"
          defaultValue="p" onChange={e => format(e.target.value)}>
          <option value="p">正文</option><option value="## ">标题</option><option value="code">代码</option>
        </select>}
        <Button type="button" variant="ghost" size="icon" className="size-8" title={name} aria-label={name}
          disabled={preview} onMouseDown={e => e.preventDefault()} onClick={() => format(mark)}><Icon /></Button>
      </div>)}
      <Button type="button" size="sm" variant="ghost" className="ml-auto" aria-pressed={preview}
        onClick={() => setPreview(!preview)}><Eye />{preview ? '编辑' : '预览'}</Button>
    </div>
    <Textarea ref={ref} aria-label="描述" value={value} onChange={e => onChange(e.target.value)}
      placeholder="请输入工作项描述，支持选中文字设置格式"
      className={preview ? 'hidden' : 'min-h-44 flex-1 resize-none border-0 p-5 leading-7 shadow-none focus-visible:ring-0 [field-sizing:fixed]'} />
    {preview && <div className="min-h-44 flex-1 overflow-auto p-5 wrap-anywhere"
      dangerouslySetInnerHTML={{ __html: renderMarkdown(value) }} />}
  </>
}
