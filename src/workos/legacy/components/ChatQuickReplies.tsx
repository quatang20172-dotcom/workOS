export const CHAT_QUICK_REPLIES = ['Bạn cập nhật tiến độ giúp mình nhé.', 'Mình đã nhận, cảm ơn bạn.', 'Bạn cho mình thêm thông tin nhé.'] as const
export function ChatQuickReplies({ onChoose }: { onChoose: (text: string) => void }) {
  return <div role="group" aria-label="Trả lời nhanh" className="flex flex-wrap gap-2 mb-2">{CHAT_QUICK_REPLIES.map(text => <button key={text} type="button" className="min-h-11 px-3 border border-line rounded-r text-xs text-left hover:bg-soft" onClick={() => onChoose(text)}>{text}</button>)}</div>
}
