import { useState } from 'react';
import { post } from '../lib/api';
import { Send, Bot, User, Sparkles } from 'lucide-react';

type Msg = { role: 'user'|'assistant'; text: string; sourceBased?: boolean };

const suggestions = [
  'Explain database normalization for Bangladesh Bank ICT exam.',
  'Teach me TCP/IP vs OSI model with key differences.',
  'Generate 10 MCQ-style practice questions on Operating Systems.',
  'Explain deadlock conditions in simple Bangla.',
  'How should I revise based on my weak topics?',
];

export default function AssistantPage() {
  const [messages, setMessages] = useState<Msg[]>([
    { role: 'assistant', text: 'Hi! I am your AI Study Assistant. I can explain syllabus topics, generate practice questions, and help you revise based on your progress. Upload your PDFs in Study Materials for source-based answers.' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const send = async (text?: string) => {
    const msg = (text ?? input).trim();
    if (!msg || loading) return;
    setInput('');
    setMessages(m => [...m, { role: 'user', text: msg }]);
    setLoading(true);
    try {
      const res = await post<any>('/assistant/chat', { message: msg });
      setMessages(m => [...m, { role: 'assistant', text: res.reply, sourceBased: res.source_based }]);
    } catch (e:any) {
      setMessages(m => [...m, { role: 'assistant', text: `Error: ${e.message}` }]);
    } finally { setLoading(false); }
  };

  return (
    <div className="space-y-6 h-full">
      <div>
        <h1 className="page-title">AI Study Assistant</h1>
        <p className="page-sub">Ask questions from your syllabus/materials. Answers prioritize your uploaded sources when available.</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        <div className="xl:col-span-3 card flex flex-col min-h-[70vh]">
          <div className="flex-1 p-5 space-y-4 overflow-y-auto">
            {messages.map((m, i) => (
              <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : ''}`}>
                {m.role === 'assistant' && <div className="w-9 h-9 rounded-xl bg-brand-100 dark:bg-brand-950/50 text-brand-600 flex items-center justify-center shrink-0"><Bot size={18}/></div>}
                <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${m.role === 'user' ? 'bg-brand-600 text-white rounded-tr-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-md'}`}>
                  {m.text}
                  {m.sourceBased && <div className="mt-2 text-xs opacity-70">Source-aware response</div>}
                </div>
                {m.role === 'user' && <div className="w-9 h-9 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200 flex items-center justify-center shrink-0"><User size={18}/></div>}
              </div>
            ))}
            {loading && <div className="flex gap-3"><div className="w-9 h-9 rounded-xl bg-brand-100 text-brand-600 flex items-center justify-center"><Bot size={18}/></div><div className="bg-slate-100 dark:bg-slate-800 rounded-2xl px-4 py-3 text-sm text-slate-500">Thinking...</div></div>}
          </div>
          <div className="p-4 border-t">
            <form onSubmit={(e)=>{e.preventDefault(); send();}} className="flex gap-2">
              <input className="input flex-1" placeholder="Ask about a topic, request practice questions, or get a revision plan..." value={input} onChange={e=>setInput(e.target.value)} />
              <button type="submit" disabled={loading} className="btn-primary px-4"><Send size={16}/></button>
            </form>
          </div>
        </div>

        <div className="card-pad">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white mb-3"><Sparkles size={16} className="text-brand-600"/> Suggested prompts</div>
          <div className="space-y-2">
            {suggestions.map((s, i) => (
              <button key={i} onClick={()=>send(s)} className="w-full text-left text-sm p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
                {s}
              </button>
            ))}
          </div>
          <div className="mt-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 text-xs text-amber-800 dark:text-amber-200">
            Configure `AI_PROVIDER` and `AI_API_KEY` in backend `.env` for full LLM-powered answers. Without a key, the assistant uses local syllabus/material-aware fallback responses.
          </div>
        </div>
      </div>
    </div>
  );
}
