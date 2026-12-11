'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import styled from 'styled-components';
import { Icon } from '@/components/ui/Icon';
import { Badge, Button } from '@/components/ui/primitives';
import type { ReplyPart } from '@/lib/domain/agent';
import { clock } from '@/lib/format';
import { useEngine } from '@/state/EngineProvider';

// 에이전트 대화(오른쪽 서랍과 에이전트 화면이 함께 씀). 대화 기록은 엔진에 있어 화면을 옮겨도 이어짐.

const CHIPS: Array<[string, string]> = [
  ['상태 요약', '지금 상태 요약'], ['이거 왜?', '이거 왜 그래?'], ['알림', '열린 알림'], ['승인 대기', '승인 대기'],
  ['판단 근거', '이 Shot 왜 이렇게 판단했어?'], ['10호기', '10호기 어때?'], ['모델', '모델 학습할 거 있어?'],
];

const Box = styled.div`
  display: flex; flex-direction: column; min-height: 0; height: 100%;
`;
const Msgs = styled.div`
  flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding: 4px 2px 12px;
`;
const Me = styled.div`
  align-self: flex-end; max-width: 85%; background: ${({ theme }) => theme.color.primary}; color: #fff; padding: 9px 13px; border-radius: 14px 14px 4px 14px; font-size: 13.5px;
`;
const Bot = styled.div`
  align-self: stretch; background: ${({ theme }) => theme.color.surfaceAlt}; border: 1px solid ${({ theme }) => theme.color.border};
  padding: 12px 14px; border-radius: 4px 14px 14px 14px; font-size: 13.5px; color: ${({ theme }) => theme.color.text};
  time { display: block; margin-top: 8px; font-size: 12.5px; color: ${({ theme }) => theme.color.textMute}; }
`;
export const ReplyBox = styled.div`
  display: flex; flex-direction: column; gap: 7px; font-size: 13.5px; line-height: 1.6;
  .title { font-weight: 700; }
  ul { padding-left: 18px; display: flex; flex-direction: column; gap: 3px; }
  .next { color: ${({ theme }) => theme.color.primaryText}; font-weight: 600; }
  .next::before { content: '→ '; }
  .mute { color: ${({ theme }) => theme.color.textMute}; font-size: 13px; }
  .card { border: 1px solid ${({ theme }) => theme.color.border}; background: ${({ theme }) => theme.color.surface}; border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
  .card > b { font-size: 13px; display: flex; align-items: center; gap: 6px; color: ${({ theme }) => theme.color.primaryText}; }
`;
const Note = styled.p`
  font-size: 13px; color: ${({ theme }) => theme.color.warningText}; background: ${({ theme }) => theme.color.warningSoft}; border-radius: 8px; padding: 6px 10px; margin-bottom: 8px;
`;
const Meta = styled.p`
  font-size: 13px; color: ${({ theme }) => theme.color.textMute}; margin-top: 8px;
`;
const Acts = styled.div`
  display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px;
`;
const Chips = styled.div`
  display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 0;
  button { border: 1px solid ${({ theme }) => theme.color.border}; background: ${({ theme }) => theme.color.surface}; border-radius: 99px; padding: 5px 11px; font-size: 13px; font-weight: 600; color: ${({ theme }) => theme.color.textSub}; }
  button:hover { border-color: ${({ theme }) => theme.color.primary}; color: ${({ theme }) => theme.color.primaryText}; }
`;
const Form = styled.form`
  display: flex; gap: 8px;
  input { flex: 1; height: 40px; border-radius: 10px; border: 1px solid ${({ theme }) => theme.color.border}; padding: 0 12px; font-size: 13.5px; outline: none; background: ${({ theme }) => theme.color.surface}; }
  input:focus { border-color: ${({ theme }) => theme.color.primary}; box-shadow: 0 0 0 3px ${({ theme }) => theme.color.primarySoft}; }
`;
const Details = styled.details`
  margin-top: 10px; font-size: 13px;
  summary { cursor: pointer; color: ${({ theme }) => theme.color.textMute}; }
  > div { margin-top: 8px; }
`;
const Wait = styled.p`
  color: ${({ theme }) => theme.color.textMute};
`;

export function ReplyView({ parts }: { parts: ReplyPart[] }) {
  return <ReplyBox>{parts.map((p, i) => <Part key={i} p={p} />)}</ReplyBox>;
}

function Part({ p }: { p: ReplyPart }): ReactNode {
  switch (p.t) {
    case 'title': return <p className="title">{p.text}</p>;
    case 'p': return <p>{p.strong ? <b>{p.text}</b> : p.text}</p>;
    case 'list': return <ul>{p.items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
    case 'next': return <p className="next">{p.text}</p>;
    case 'mute': return <p className="mute">{p.text}</p>;
    case 'card': return <div className="card"><b><Icon name="agent" size={14} />에이전트 · {p.title}</b>{p.parts.map((x, i) => <Part key={i} p={x} />)}</div>;
  }
}

/** 언어모델 답: '- ' 줄은 목록, 나머지는 문단, **굵게** */
function LlmAnswer({ text }: { text: string }) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const out: ReactNode[] = [];
  let li: string[] = [];
  const inl = (s: string) => s.split(/(\*\*.+?\*\*)/g).map((seg, i) => (seg.startsWith('**') && seg.endsWith('**') ? <b key={i}>{seg.slice(2, -2)}</b> : seg));
  const flush = () => { if (li.length) { out.push(<ul key={`u${out.length}`}>{li.map((x, i) => <li key={i}>{inl(x)}</li>)}</ul>); li = []; } };
  for (const l of lines) {
    const m = l.match(/^(?:[-•·*]|\d+[.)]|[①-⑨])\s*(.*)$/);
    if (m) li.push(m[1]); else { flush(); out.push(<p key={`p${out.length}`}>{inl(l)}</p>); }
  }
  flush();
  return <ReplyBox>{out}</ReplyBox>;
}

export function AgentChat({ autoFocus }: { autoFocus?: boolean }) {
  const e = useEngine();
  const [q, setQ] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const msgs = e.agent.msgs;

  useEffect(() => { e.agent.greet(); e.emit(); }, [e]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight }); }, [msgs.length, msgs[msgs.length - 1]?.waiting]);
  useEffect(() => { if (autoFocus) setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 200); }, [autoFocus]);

  const submit = (ev: FormEvent) => { ev.preventDefault(); const v = q.trim(); if (!v) return; setQ(''); e.agent.ask(v); };

  return (
    <Box>
      <Msgs ref={listRef} aria-live="polite">
        {msgs.map((m) => m.who === 'me' ? <Me key={m.id}>{m.text}</Me> : (
          <Bot key={m.id}>
            {m.note ? <Note>{m.note}</Note> : null}
            {m.waiting ? <Wait>답을 만드는 중… (로컬 언어모델)</Wait>
              : m.llm ? (
                <>
                  <LlmAnswer text={m.llm.answer} />
                  <Meta>{m.llm.meta}</Meta>
                  {m.reply ? <Details><summary>화면 근거(규칙 답) 보기</summary><div><ReplyView parts={m.reply.parts} /></div></Details> : null}
                </>
              ) : m.reply ? <ReplyView parts={m.reply.parts} /> : null}
            {!m.waiting && m.reply?.actions.length ? (
              <Acts>{m.reply.actions.map((a) => <Link key={a.href + a.label} href={a.href} onClick={() => e.agentOpen && e.setAgentOpen(false)}><Button as="span" $size="sm">{a.label}</Button></Link>)}</Acts>
            ) : null}
            <time>{clock(m.at)}</time>
          </Bot>
        ))}
      </Msgs>
      <Chips>{CHIPS.map(([label, qq]) => <button key={label} type="button" onClick={() => e.agent.ask(qq)}>{label}</button>)}</Chips>
      <Form onSubmit={submit}>
        <input ref={inputRef} value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="물어보세요 (예: 이 제품 어디서 왔어?)" aria-label="에이전트에게 질문" autoComplete="off" />
        <Button type="submit" $v="primary"><Icon name="send" size={15} />보내기</Button>
      </Form>
    </Box>
  );
}

export function AgentStatusBadge() {
  const e = useEngine();
  return e.agent.up ? <Badge tone="success" dot>연결됨{e.agent.model ? ` · ${e.agent.model}` : ''}</Badge> : <Badge tone="neutral" dot>꺼짐</Badge>;
}
