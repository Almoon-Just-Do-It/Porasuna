import { useEffect, useRef, useState } from 'react';
import { get, post } from '../lib/api';
import type { Exam, Question, ExamResult } from '../types';
import { useNavigate, useParams } from 'react-router-dom';
import { Clock, CheckCircle2, XCircle, AlertTriangle, Play, Send } from 'lucide-react';
import { statusBadge } from '../lib/utils';

export default function DailyExamPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const [exams, setExams] = useState<any[]>([]);
  const [exam, setExam] = useState<Exam | null>(null);
  const [answers, setAnswers] = useState<Record<number, {selected_option?: string; answer_text?: string}>>({});
  const [review, setReview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const answersRef = useRef<Record<number, {selected_option?: string; answer_text?: string}>>({});
  const submittedRef = useRef(false);

  useEffect(() => { answersRef.current = answers; }, [answers]);

  const loadList = async () => { setExams(await get('/exams')); };
  const loadExam = async (id: string) => {
    setLoading(true);
    submittedRef.current = false;
    try {
      const isReview = window.location.pathname.endsWith('/review');
      if (isReview) {
        const r = await get(`/exams/${id}/review`);
        setReview(r); setExam(r.exam);
      } else {
        const e = await get(`/exams/${id}`);
        setExam(e); setReview(null);
        const init: any = {};
        (e.questions||[]).forEach((q:Question)=>{ init[q.id] = {selected_option:'', answer_text:''}; });
        // restore saved answers if any
        try {
          const saved = await get<any[]>(`/exams/${id}/saved`);
          saved.forEach((a:any) => { if (init[a.question_id]) init[a.question_id] = { selected_option: a.selected_option || '', answer_text: a.answer_text || '' }; });
        } catch {}
        setAnswers(init);
        answersRef.current = init;
        if (e.status === 'in_progress' && e.started_at) {
          const started = new Date(e.started_at + (String(e.started_at).endsWith('Z') ? '' : 'Z')).getTime();
          const end = started + e.duration_minutes * 60 * 1000;
          setRemaining(Math.max(0, Math.floor((end - Date.now())/1000)));
        } else {
          setRemaining(e.duration_minutes * 60);
        }
      }
      await loadList();
    } finally { setLoading(false); }
  };

  useEffect(() => { if (examId) loadExam(examId); else { setLoading(true); loadList().finally(()=>setLoading(false)); } }, [examId]);

  useEffect(() => {
    if (remaining === null || review || !exam || exam.status !== 'in_progress') return;
    if (remaining <= 0) { if (!submittedRef.current) handleSubmit(true); return; }
    const t = setInterval(() => setRemaining(r => (r===null?null: Math.max(0, r-1))), 1000);
    return () => clearInterval(t);
  }, [remaining, exam?.status, review, exam?.id]);

  // autosave every 20 seconds while in progress
  useEffect(() => {
    if (!exam || exam.status !== 'in_progress' || review) return;
    const t = setInterval(async () => {
      try {
        const payload = { answers: Object.entries(answersRef.current).map(([qid, a]) => ({ question_id: Number(qid), selected_option: a.selected_option || '', answer_text: a.answer_text || '' })) };
        await post(`/exams/${exam.id}/save`, payload);
      } catch {}
    }, 20000);
    return () => clearInterval(t);
  }, [exam?.id, exam?.status, review]);

  const generateToday = async () => {
    try {
      const r = await post<any>('/exams/daily/generate', {});
      if (r.ai_questions > 0) alert(`Exam ready (${r.ai_questions} AI-generated + ${r.bank_questions || 0} bank questions).`);
      navigate(`/exams/${r.exam_id}`);
    } catch (e:any) { alert(e.message); }
  };
  const start = async () => { if (!exam) return; await post(`/exams/${exam.id}/start`, {}); await loadExam(String(exam.id)); };
  const handleSubmit = async (auto=false) => {
    if (!exam || submittedRef.current) return;
    if (!auto && !confirm('Submit exam now?')) return;
    submittedRef.current = true;
    setSubmitting(true);
    try {
      const payload = { answers: Object.entries(answersRef.current).map(([qid, a]) => ({ question_id: Number(qid), selected_option: a.selected_option || '', answer_text: a.answer_text || '' })) };
      await post(`/exams/${exam.id}/submit`, payload);
      navigate(`/exams/${exam.id}/review`);
    } catch(e:any){ submittedRef.current = false; alert(e.message); } finally { setSubmitting(false); }
  };

  const saveNow = async () => {
    if (!exam) return;
    try {
      const payload = { answers: Object.entries(answers).map(([qid, a]) => ({ question_id: Number(qid), selected_option: a.selected_option || '', answer_text: a.answer_text || '' })) };
      await post(`/exams/${exam.id}/save`, payload);
    } catch {}
  };

  const fmtTime = (s: number) => `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;

  if (!examId) {
    return (
      <div className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="page-title">Daily Examination</h1>
            <p className="page-sub">Auto-generates at 9:00 PM (Asia/Dhaka). 60-minute timer, auto-save/submit, and instant evaluation.</p>
          </div>
          <button onClick={generateToday} className="btn-primary"><Play size={16}/> Generate Today's Exam</button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card-pad bg-gradient-to-br from-brand-500/10 to-violet-500/10"><div className="text-xs text-slate-500">Auto schedule</div><div className="font-semibold text-slate-900 dark:text-white mt-1">Daily at 9:00 PM</div><div className="text-xs text-slate-500 mt-1">60-minute timer with autosave</div></div>
        <div className="card-pad bg-gradient-to-br from-emerald-500/10 to-cyan-500/10"><div className="text-xs text-slate-500">Evaluation</div><div className="font-semibold text-slate-900 dark:text-white mt-1">Instant results</div><div className="text-xs text-slate-500 mt-1">MCQ auto-graded + answer review</div></div>
        <div className="card-pad bg-gradient-to-br from-amber-500/10 to-rose-500/10"><div className="text-xs text-slate-500">Insights</div><div className="font-semibold text-slate-900 dark:text-white mt-1">Weak-topic analysis</div><div className="text-xs text-slate-500 mt-1">Recommendations after each exam</div></div>
      </div>
      <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b font-semibold text-slate-900 dark:text-white">Exam History</div>
          <div className="divide-y">
            {loading ? <div className="p-5 text-slate-500">Loading...</div> : exams.length === 0 ? <div className="p-8 text-center text-slate-500">No exams yet. Generate today's exam to begin.</div> :
              exams.map(e => (
                <div key={e.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-800 dark:text-slate-100">{e.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{e.exam_type} • {e.total_marks} marks • {e.duration_minutes} min {e.exam_date ? `• ${e.exam_date}` : ''}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    {e.obtained_marks != null && <span className="text-sm font-semibold">{e.obtained_marks}/{e.total_marks}</span>}
                    <span className={`${statusBadge(e.status)} capitalize`}>{e.status}</span>
                    {e.status === 'submitted' || e.status === 'evaluated' ? (
                      <button onClick={()=>navigate(`/exams/${e.id}/review`)} className="btn-secondary">Review</button>
                    ) : (
                      <button onClick={()=>navigate(`/exams/${e.id}`)} className="btn-primary">Open</button>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>
    );
  }

  if (loading) return <div className="text-slate-500">Loading exam...</div>;

  // Review mode
  if (review) {
    const r: ExamResult = review.result;
    return (
      <div className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="page-title">Exam Review</h1>
            <p className="page-sub">{review.exam.title}</p>
          </div>
          <button onClick={()=>navigate('/exams')} className="btn-secondary">Back to Exams</button>
        </div>
        {r && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[
              {label:'Score', value:`${r.obtained_marks}/${r.total_marks}`},
              {label:'Accuracy', value:`${r.accuracy}%`},
              {label:'Correct', value:r.correct_count},
              {label:'Incorrect', value:r.incorrect_count},
              {label:'Unanswered', value:r.unanswered_count},
            ].map((c,i)=>(<div key={i} className="card-pad text-center"><div className="text-xs text-slate-500">{c.label}</div><div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{c.value}</div></div>))}
          </div>
        )}
        {r?.recommendations && <div className="card-pad bg-brand-50/50 dark:bg-brand-950/20 border-brand-100"><div className="font-semibold text-brand-800 dark:text-brand-200 mb-1">AI Recommendations</div><p className="text-sm text-slate-700 dark:text-slate-300">{r.recommendations}</p></div>}
        <div className="space-y-4">
          {review.questions.map((q: Question, idx: number) => (
            <div key={q.id} className="card-pad">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <div className="text-xs text-slate-500 mb-1">Q{idx+1} • {q.subject_name} • {q.difficulty} • {q.marks} mark(s)</div>
                  <div className="font-medium text-slate-900 dark:text-white">{q.question_text}</div>
                </div>
                {q.is_correct === true ? <span className="badge-green flex items-center gap-1"><CheckCircle2 size={12}/> Correct</span> :
                 q.is_correct === false && (q.selected_option || q.user_answer) ? <span className="badge-rose flex items-center gap-1"><XCircle size={12}/> Incorrect</span> :
                 <span className="badge-amber flex items-center gap-1"><AlertTriangle size={12}/> Unanswered</span>}
              </div>
              {q.options?.length > 0 && (
                <div className="space-y-2 mb-3">
                  {q.options.map((opt, oi) => {
                    const letter = String.fromCharCode(65+oi);
                    const isCorrect = q.correct_answer?.toUpperCase() === letter;
                    const isSelected = q.selected_option?.toUpperCase() === letter;
                    return <div key={oi} className={`px-3 py-2 rounded-lg text-sm border ${isCorrect ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-200' : isSelected ? 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:border-rose-800 dark:text-rose-200' : 'bg-slate-50 dark:bg-slate-800/40'}`}>
                      <span className="font-semibold mr-2">{letter}.</span>{opt}
                      {isCorrect && <span className="ml-2 text-xs font-medium">(Correct)</span>}
                      {isSelected && !isCorrect && <span className="ml-2 text-xs font-medium">(Your answer)</span>}
                    </div>;
                  })}
                </div>
              )}
              {q.question_type !== 'mcq' && (
                <div className="space-y-2 mb-3 text-sm">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40"><span className="font-medium">Your answer: </span>{q.user_answer || <span className="text-slate-400">Not answered</span>}</div>
                  <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/20"><span className="font-medium">Model answer: </span>{q.correct_answer}</div>
                </div>
              )}
              {(q.explanation || q.ai_feedback) && <div className="text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg"><span className="font-medium">Explanation: </span>{q.ai_feedback || q.explanation}</div>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Exam taking mode
  if (!exam) return <div>Exam not found.</div>;
  const started = exam.status === 'in_progress';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="page-title">{exam.title}</h1>
          <p className="page-sub">{exam.total_marks} marks • {exam.duration_minutes} minutes • {exam.questions?.length || 0} questions</p>
        </div>
        <div className="flex items-center gap-3">
          {started && remaining !== null && (
            <div className={`px-4 py-2 rounded-xl font-mono font-bold text-lg ${remaining < 300 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'}`}>
              <Clock size={16} className="inline mr-2 -mt-0.5"/>{fmtTime(remaining)}
            </div>
          )}
          {!started && exam.status === 'scheduled' && <button onClick={start} className="btn-primary"><Play size={16}/> Start Exam</button>}
          {started && <button onClick={saveNow} className="btn-secondary">Save</button>}
          {started && <button onClick={()=>handleSubmit(false)} disabled={submitting} className="btn-primary"><Send size={16}/> {submitting?'Submitting...':'Submit Exam'}</button>}
        </div>
      </div>

      {!started && exam.status === 'scheduled' && (
        <div className="card-pad text-center py-10">
          <Clock size={40} className="mx-auto text-brand-600 mb-3"/>
          <h3 className="font-semibold text-lg">Ready to start?</h3>
          <p className="text-slate-500 text-sm mt-1 max-w-md mx-auto">Once started, a {exam.duration_minutes}-minute countdown begins. Your answers auto-save in state and the exam auto-submits when time expires.</p>
          <button onClick={start} className="btn-primary mt-5">Start Exam</button>
        </div>
      )}

      {started && (
        <div className="space-y-4">
          {exam.questions?.map((q, idx) => (
            <div key={q.id} className="card-pad">
              <div className="text-xs text-slate-500 mb-1">Question {idx+1} • {q.subject_name} • <span className="capitalize">{q.difficulty}</span> • {q.marks} mark(s)</div>
              <div className="font-medium text-slate-900 dark:text-white mb-3">{q.question_text}</div>
              {q.question_type === 'mcq' && q.options?.length > 0 ? (
                <div className="space-y-2">
                  {q.options.map((opt, oi) => {
                    const letter = String.fromCharCode(65+oi);
                    const selected = answers[q.id]?.selected_option === letter;
                    return (
                      <label key={oi} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition ${selected ? 'bg-brand-50 border-brand-300 dark:bg-brand-950/30 dark:border-brand-700' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
                        <input type="radio" name={`q-${q.id}`} checked={selected} onChange={()=>setAnswers(a=>({...a, [q.id]: {...a[q.id], selected_option: letter}}))} />
                        <span className="font-medium text-slate-500 w-5">{letter}.</span>
                        <span className="text-sm text-slate-800 dark:text-slate-100">{opt}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <textarea className="input min-h-[120px]" placeholder="Write your answer here..." value={answers[q.id]?.answer_text || ''} onChange={e=>setAnswers(a=>({...a, [q.id]: {...a[q.id], answer_text: e.target.value}}))} />
              )}
            </div>
          ))}
          <div className="flex justify-end"><button onClick={()=>handleSubmit(false)} disabled={submitting} className="btn-primary px-8 py-3"><Send size={16}/> {submitting?'Submitting...':'Submit Exam'}</button></div>
        </div>
      )}
    </div>
  );
}
