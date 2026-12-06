import { Component, useState, type ComponentType, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { META } from './lib/meta';
import LoadingState from './components/primitives/LoadingState';
import ThinkingState from './components/primitives/ThinkingState';
import StreamingText from './components/primitives/StreamingText';
import ApprovalCard from './components/primitives/ApprovalCard';
import ToolChips from './components/primitives/ToolChips';
import TaskRows from './components/primitives/TaskRows';
import ChatComposer from './components/primitives/ChatComposer';
import PromptBar from './components/primitives/PromptBar';
import RecommendationCard from './components/primitives/RecommendationCard';
import ContextCards from './components/primitives/ContextCards';
import DiffTable from './components/primitives/DiffTable';
import RecordsTable from './components/primitives/RecordsTable';
import FilterTable from './components/primitives/FilterTable';
import SidebarNav from './components/primitives/SidebarNav';
import SearchList from './components/primitives/SearchList';
import Flowchart from './components/primitives/Flowchart';
import InsightCards from './components/primitives/InsightCards';
import CodeBlock from './components/primitives/CodeBlock';
import FineTuneCard from './components/primitives/FineTuneCard';
import SelectionActions from './components/primitives/SelectionActions';
import AgentScreen from './components/primitives/AgentScreen';
import './compiled.css';
import './catalog.css';

const components: Record<string, ComponentType<{ variant?: string }>> = {
  'loading-state': props => <LoadingState {...props} videoSrc="" />, 'thinking-state': ThinkingState, 'streaming-text': StreamingText,
  'approval-card': ApprovalCard, 'tool-chips': ToolChips, 'task-rows': TaskRows, 'chat-composer': ChatComposer,
  'prompt-bar': PromptBar, 'recommendation-card': RecommendationCard, 'context-cards': ContextCards,
  'diff-table': DiffTable, 'records-table': RecordsTable, 'filter-table': FilterTable, 'sidebar-nav': SidebarNav,
  search: SearchList, flowchart: Flowchart, 'insight-cards': InsightCards, 'code-block': CodeBlock,
  'fine-tune-card': FineTuneCard, 'selection-actions': SelectionActions, 'agent-screen': AgentScreen,
};

class SpecimenBoundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(error: Error) { return { error: error.message }; }
  render() { return this.state.error ? <p role="alert">Component could not render: {this.state.error}</p> : this.props.children; }
}

function Catalog() {
  const [selected, setSelected] = useState('approval-card');
  const [variant, setVariant] = useState('');
  const [theme, setTheme] = useState('light');
  const [query, setQuery] = useState('');
  const item = META.find(item => item.id === selected)!;
  const Specimen = components[selected];
  const changeTheme = (next: string) => { setTheme(next); document.documentElement.dataset.theme = next; };
  return <div className="catalog-shell">
    <header className="catalog-header"><a className="catalog-brand" href="#">⌘ <strong>Robotics Workbench</strong><span>/</span>Dev UI</a><div><span className="catalog-count">21 components</span><label className="catalog-theme">Theme<select aria-label="Theme" value={theme} onChange={event => changeTheme(event.target.value)}><option value="light">Light</option><option value="dark">Dark</option></select></label></div></header>
    <nav className="catalog-nav" aria-label="Beautiful UI components"><div className="catalog-nav-title">BEAUTIFUL UI <span>21</span></div><label className="catalog-search">Find a component<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search components…" /></label><div className="catalog-links">{META.filter(item => item.title.toLowerCase().includes(query.toLowerCase())).map((item, index) => <button key={item.id} type="button" data-component={item.id} aria-current={selected === item.id ? 'page' : undefined} onClick={() => { setSelected(item.id); setVariant(''); }}><span>{String(META.indexOf(item) + 1).padStart(2, '0')}</span>{item.title}<span aria-hidden="true">↗</span></button>)}</div><p className="catalog-credit">Beautiful UI · MIT<br />Shane Levine / Turbo</p></nav>
    <main className="catalog-main"><div className="catalog-breadcrumb">Design system <span>/</span> Components <span>/</span> {item.title}</div><div className="catalog-title"><div><p className="catalog-eyebrow">COMPONENT {String(META.indexOf(item) + 1).padStart(2, '0')} / 21</p><h1>{item.title}</h1><p>{item.caption}</p></div><a href={`https://www.beautifului.dev/#${item.id}`} target="_blank" rel="noreferrer">View original ↗</a></div>
      <p className="catalog-notice" role="note">Interactive component fixture · sample data only. No files, providers, hardware, microphone or screen capture are connected.</p>
      <section className="catalog-preview" aria-labelledby="preview-title"><div className="catalog-preview-bar"><h2 id="preview-title">Preview</h2><div>{item.variants?.map(name => <button type="button" key={name} aria-pressed={(variant || item.variants?.[0]) === name} onClick={() => setVariant(name)}>{name}</button>)}</div><span>Source installed ✓</span></div><div className={`beautiful-ui catalog-stage ${theme === 'dark' ? 'dark' : ''}`} data-component-preview={selected}><SpecimenBoundary key={selected + variant}><Specimen variant={variant || item.variants?.[0]} /></SpecimenBoundary></div></section>
      <div className="catalog-details"><section><h2>In this project</h2><p>Every component is installed as editable source. This catalog keeps the original interactions available for design work. Live workbench surfaces use identified application facts and the existing action coordinator.</p></section><section><h2>Source & license</h2><code>ui/beautiful/components/primitives/{item.file}</code><p><a href="https://www.beautifului.dev/license">MIT · Copyright 2026 Shane Levine</a></p><p className="catalog-muted">Pinned source: 44a274e · 21 of 21 components</p></section></div>
    </main><div className={`beautiful-ui beautiful-ui-portal ${theme === 'dark' ? 'dark' : ''}`} />
  </div>;
}

createRoot(document.getElementById('root')!).render(<Catalog />);
