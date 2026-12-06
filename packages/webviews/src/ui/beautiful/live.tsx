import ContextCards from './components/primitives/ContextCards';
import CodeBlock from './components/primitives/CodeBlock';
import ToolChips from './components/primitives/ToolChips';
import LoadingState from './components/primitives/LoadingState';
import './compiled.css';
import './host.css';

export function EvidenceCards({ title, body, source }: { title: string; body: string; source: string }) {
  return <div className="beautiful-ui" data-host="true"><ContextCards
    chunks={[{ title, body, source, chars: `${body.length} characters`, badge: 'SRC', tone: 'bg-inset' }]}
    animate={false} labels={{ header: 'Retained evidence', count: '1' }} /></div>;
}

export function EvidenceCode({ value, filename }: { value: string; filename: string }) {
  return <div className="beautiful-ui" data-host="true"><CodeBlock lines={value.split('\n')} code={value} filename={filename} /></div>;
}

export function ObservedTools({ activities }: { activities: readonly { id: string; title: string; summary: string }[] }) {
  return <div className="beautiful-ui" data-host="true"><ToolChips className="live-observed-tools"
    steps={activities.map(item => ({ id: item.id, icon: 'read', label: item.title, chip: 'Observed activity', mono: false, detailMono: false, detail: [{ text: item.summary }] }))}
    animate={false} diffs={[]} diffLines={{}} labels={{ header: `${activities.length} observed ${activities.length === 1 ? 'activity' : 'activities'}`, more: '' }} /></div>;
}

export function RetainedLoading({ label }: { label: string }) {
  return <div className="beautiful-ui" data-host="true"><LoadingState label={label} showElapsed={false} /></div>;
}
