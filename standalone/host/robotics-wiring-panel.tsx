import * as React from '@theia/core/shared/react';
import URI from '@theia/core/lib/common/uri';
import { documentFileKey } from './robotics-document-save';
import {
  type Definition, type Endpoint, type Part, type PartDetail, type RoboticsWiringService, type Rule, type Stamp, type Subject,
  type WiringAction, type WiringEdit, type WiringReview, type WiringSnapshot,
  isWiringReply, sameStamp,
} from '../common/robotics-wiring-protocol';

export function wiringSketchUri(sketchUri: string | undefined, workspaceUri: URI | undefined, roots: readonly URI[]): string | undefined {
  if (!sketchUri || !workspaceUri) return undefined;
  try {
    const sketch = new URI(sketchUri);
    if (sketch.scheme === 'file' && !sketch.authority && !sketch.query && !sketch.fragment &&
        sketch.toString() === workspaceUri.toString() && roots.some(root => root.toString() === sketch.toString())) return sketchUri;
  } catch {
    // An unreadable or switching workspace has no write scope.
  }
  return undefined;
}
export function manifestEditorOpen(manifestUri: string, models: readonly { uri: string }[]): boolean {
  const key = documentFileKey(new URI(manifestUri));
  return models.some(model => documentFileKey(new URI(model.uri)) === key);
}

type Props = {
  readonly service: RoboticsWiringService;
  readonly active: boolean;
  readonly currentSketch: () => string | undefined;
  readonly openModels: () => readonly { uri: string }[];
};
type Draft = { scope: string; stamp: Stamp; edit: WiringEdit };
type Review = { scope: string; stamp: Stamp; review: WiringReview };
const unknownPart = 'Unresolved part';
const notice = (error: unknown) => error instanceof Error ? error.message : 'Wiring action failed.';
const blocking = (rule: Rule) => rule.severity === 'error' && rule.outcome === 'fail';
const netName = (net: WiringSnapshot['nets'][number]) => net.label || 'Unnamed net';

function endpointPin(snapshot: WiringSnapshot, part: Part, pinId: string): WiringSnapshot['pins'][string][number] | undefined {
  const key = pinId.toLowerCase();
  return snapshot.pins[part.componentId]?.find(pin => part.definition
    ? pin.pinId.toLowerCase() === key || pin.aliases.some(alias => alias.toLowerCase() === key)
    : pin.pinId === pinId);
}

function EndpointName({ endpoint, snapshot }: { endpoint: Endpoint; snapshot: WiringSnapshot }): React.ReactElement {
  const part = snapshot.parts.find(part => part.componentId.toLowerCase() === endpoint.componentId.toLowerCase());
  const pin = part && endpointPin(snapshot, part, endpoint.pinId);
  return <span>{part?.label ?? 'Missing component ' + endpoint.componentId} / {pin?.label ?? 'Unknown pin ' + endpoint.pinId}
    {pin && pin.pinId !== endpoint.pinId ? ' (' + endpoint.pinId + ')' : ''}</span>;
}

type DiagramBounds = { x: number; y: number; width: number; height: number };
type Camera = { x: number; y: number; zoom: number };
const componentWidth = 228;
const netX = 420;
const netWidth = 188;
const pinHeight = 24;
const diagramPadding = 16;
const maxZoom = 2;

function wiringDiagram(snapshot: WiringSnapshot) {
  const partsById = new Map(snapshot.parts.map(part => [part.componentId.toLowerCase(), { part, pins: new Map<string, string>() }]));
  const definitions = new Set(snapshot.catalog.map(item => JSON.stringify([item.definitionId, item.definitionVersion])));
  const nets = snapshot.nets.map(net => {
    let missing = 0;
    const members: Endpoint[] = [];
    for (const endpoint of net.members) {
      const item = partsById.get(endpoint.componentId.toLowerCase());
      if (!item) { missing++; continue; }
      const { part, pins } = item;
      const pin = endpointPin(snapshot, part, endpoint.pinId);
      const pinId = pin?.pinId ?? endpoint.pinId;
      pins.set(pinId, pin?.label ?? 'Unknown pin ' + pinId);
      members.push({ componentId: part.componentId, pinId });
    }
    return { net, members, missing };
  });
  const anchors = new Map<string, Map<string, number>>();
  let nextY = 0;
  const parts = Array.from(partsById.values(), ({ part, pins: connectedPins }) => {
    const pinAnchors = new Map<string, number>();
    anchors.set(part.componentId, pinAnchors);
    const pins = Array.from(connectedPins, ([id, label], index) => {
      const y = 62 + index * pinHeight;
      pinAnchors.set(id, nextY + y);
      return { id, label, y };
    });
    const bounds = { x: 0, y: nextY, width: componentWidth, height: 55 + pins.length * pinHeight };
    nextY += bounds.height + 20;
    const resolved = part.definition && definitions.has(JSON.stringify([part.definition.definitionId, part.definition.definitionVersion]));
    return { part, resolved, pins, bounds };
  });
  const netHeight = 52;
  const netSpacing = netHeight + 20;
  const height = Math.max(nextY - 20, nets.length * netSpacing - 20, netHeight);
  const connections = nets.map(({ net, members, missing }, index) => {
    const y = nets.length === 1 ? (height - netHeight) / 2 : index * (height - netHeight) / (nets.length - 1);
    const bounds = { x: netX, y, width: netWidth, height: netHeight };
    const branches = new Map<string, number>();
    for (const { componentId, pinId } of members) {
      const anchor = anchors.get(componentId)?.get(pinId);
      if (anchor !== undefined) branches.set(componentId + ':' + pinId, anchor);
    }
    let top = y;
    let bottom = y + netHeight;
    for (const anchor of branches.values()) {
      top = Math.min(top, anchor);
      bottom = Math.max(bottom, anchor);
    }
    const focus = branches.size ? { x: 0, y: top - 10, width: netX + netWidth, height: bottom - top + 20 } : bounds;
    return { net, missing, bounds, focus, branches };
  });
  return { parts, connections, bounds: { x: 0, y: 0, width: nets.length ? netX + netWidth : componentWidth, height } };
}

function DiagramLabel({ text, y, width }: { text: string; y: number; width: number }): React.ReactElement {
  return <svg x={12} y={y} width={width - 24} height={20} overflow="hidden"><text y={15}>{text}</text></svg>;
}

function WiringDiagram({ snapshot, selection, select, hidden }: {
  snapshot: WiringSnapshot; selection: Subject | undefined; select: (subject: Subject | undefined) => void; hidden: boolean;
}): React.ReactElement {
  const diagram = React.useMemo(() => wiringDiagram(snapshot), [snapshot]);
  const [camera, setCamera] = React.useState<Camera>();
  const [size, setSize] = React.useState({ width: 1, height: 1 });
  const viewport = React.useRef<HTMLDivElement>(null);
  const drag = React.useRef<{ pointerId: number; x: number; y: number; camera: Camera } | undefined>(undefined);
  const descriptionId = React.useId();
  const hasItems = diagram.parts.length > 0 || diagram.connections.length > 0;
  React.useEffect(() => {
    const element = viewport.current;
    if (!element || hidden) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setSize({ width, height });
    });
    observer.observe(element);
    return () => { observer.disconnect(); drag.current = undefined; };
  }, [hidden, hasItems]);

  function fit(bounds: DiagramBounds): Camera {
    const zoom = Math.min(maxZoom, Math.max(1, size.width - 2 * diagramPadding) / bounds.width,
      Math.max(1, size.height - 2 * diagramPadding) / bounds.height);
    return { zoom, x: (size.width - bounds.width * zoom) / 2 - bounds.x * zoom,
      y: (size.height - bounds.height * zoom) / 2 - bounds.y * zoom };
  }
  function boundAxis(offset: number, visible: number, content: number): number {
    return content + 2 * diagramPadding <= visible ? (visible - content) / 2
      : Math.max(visible - content - diagramPadding, Math.min(diagramPadding, offset));
  }
  function bounded(view: Camera): Camera {
    return { zoom: view.zoom, x: boundAxis(view.x, size.width, diagram.bounds.width * view.zoom),
      y: boundAxis(view.y, size.height, diagram.bounds.height * view.zoom) };
  }
  const all = fit(diagram.bounds);
  const view = bounded(camera && camera.zoom >= all.zoom ? camera : all);
  function zoomBy(factor: number): void {
    const zoom = Math.min(maxZoom, Math.max(all.zoom, view.zoom * factor));
    const ratio = zoom / view.zoom;
    setCamera(bounded({ zoom, x: size.width / 2 - (size.width / 2 - view.x) * ratio,
      y: size.height / 2 - (size.height / 2 - view.y) * ratio }));
  }
  function move(x: number, y: number): void {
    setCamera(bounded({ ...view, x: view.x + x, y: view.y + y }));
  }
  const selected = selection?.kind === 'component' ? diagram.parts.find(item => item.part.componentId === selection.id)?.bounds
    : diagram.connections.find(item => item.net.netId === selection?.id)?.focus;
  return <section aria-label="Wiring diagram" hidden={hidden}>
    {hasItems ? <>
      <div className="rw-wiring-actions" role="group" aria-label="Diagram controls">
        <button type="button" onClick={() => zoomBy(1 / 1.25)} disabled={view.zoom <= all.zoom}>Zoom out</button>
        <button type="button" onClick={() => zoomBy(1.25)} disabled={view.zoom >= maxZoom}>Zoom in</button>
        <button type="button" onClick={() => setCamera(undefined)}>Fit all</button>
        <button type="button" onClick={() => selected && setCamera(bounded(fit(selected)))} disabled={!selected}>Fit selection</button>
        <output aria-label="Diagram zoom">{Number((view.zoom * 100).toPrecision(3))}%</output>
        <label>Inspect <select value={selected && selection ? selection.kind + ':' + selection.id : ''} onChange={event => {
          const [kind, id] = event.currentTarget.value.split(':');
          select(kind === 'component' || kind === 'net' ? { kind, id } : undefined);
        }}>
          <option value="">Select a component or net</option>
          <optgroup label="Components">{snapshot.parts.map(part => <option key={part.componentId} value={'component:' + part.componentId}>{part.label}</option>)}</optgroup>
          <optgroup label="Nets">{snapshot.nets.map(net => <option key={net.netId} value={'net:' + net.netId}>{netName(net)}</option>)}</optgroup>
        </select></label>
      </div>
      <div className="rw-wiring-viewport" ref={viewport} role="region" aria-label="Intended wiring canvas" aria-describedby={descriptionId}
        tabIndex={0} onKeyDown={event => {
          if (event.altKey || event.ctrlKey || event.metaKey) return;
          switch (event.key) {
            case 'ArrowLeft': move(40, 0); break;
            case 'ArrowRight': move(-40, 0); break;
            case 'ArrowUp': move(0, 40); break;
            case 'ArrowDown': move(0, -40); break;
            case '+': case '=': zoomBy(1.25); break;
            case '-': zoomBy(1 / 1.25); break;
            case 'Home': setCamera(undefined); break;
            default: return;
          }
          event.preventDefault();
        }} onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return;
          drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, camera: view };
        }} onPointerMove={event => {
          const start = drag.current;
          if (!start || start.pointerId !== event.pointerId) return;
          const x = event.clientX - start.x;
          const y = event.clientY - start.y;
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            if (Math.hypot(x, y) < 4) return;
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          setCamera(bounded({ ...start.camera, x: start.camera.x + x, y: start.camera.y + y }));
        }} onPointerUp={() => { drag.current = undefined; }} onPointerCancel={() => { drag.current = undefined; }}
        onPointerLeave={event => { if (!event.currentTarget.hasPointerCapture(event.pointerId)) drag.current = undefined; }}
        onLostPointerCapture={() => { drag.current = undefined; }}>
        <svg aria-hidden="true" width="100%" height="100%" viewBox={`0 0 ${size.width} ${size.height}`}>
          <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
            {diagram.connections.map(({ net, branches, bounds }) => <g key={net.netId} data-net-id={net.netId}
              className="rw-wiring-branches" data-selected={selection?.kind === 'net' && selection.id === net.netId}
              onClick={() => select({ kind: 'net', id: net.netId })}>
              <title>{netName(net)}</title>
              {Array.from(branches, ([endpoint, y]) => <path key={endpoint} data-endpoint={endpoint}
                d={`M ${componentWidth},${y} C ${componentWidth + 72},${y} ${netX - 72},${bounds.y + 26} ${netX},${bounds.y + 26}`} />)}
            </g>)}
            {diagram.parts.map(({ part, resolved, pins, bounds }) => <g key={part.componentId} data-component-id={part.componentId}
              className="rw-wiring-symbol" data-selected={selection?.kind === 'component' && selection.id === part.componentId}
              transform={`translate(${bounds.x} ${bounds.y})`} onClick={() => select({ kind: 'component', id: part.componentId })}>
              <title>{part.label}</title>
              <rect width={bounds.width} height={bounds.height} rx={5} />
              <DiagramLabel text={part.label} width={bounds.width} y={5} />
              {!resolved && <DiagramLabel text="Identity unresolved" width={bounds.width} y={27} />}
              {pins.map(pin => <g key={pin.id} data-pin-id={pin.id}>
                <title>{pin.label + ' · ' + pin.id}</title>
                <DiagramLabel text={pin.label} width={bounds.width - 8} y={pin.y - 11} />
                <circle cx={bounds.width} cy={pin.y} r={4} />
              </g>)}
            </g>)}
            {diagram.connections.map(({ net, missing, bounds }) => <g key={net.netId} data-net-id={net.netId}
              className="rw-wiring-symbol" data-selected={selection?.kind === 'net' && selection.id === net.netId}
              transform={`translate(${bounds.x} ${bounds.y})`} onClick={() => select({ kind: 'net', id: net.netId })}>
              <title>{netName(net)}</title>
              <rect width={bounds.width} height={bounds.height} rx={5} />
              <DiagramLabel text={netName(net)} width={bounds.width} y={5} />
              <DiagramLabel text={missing ? `Missing endpoints: ${missing}` : 'Intended net'} width={bounds.width} y={27} />
              {net.members.length > missing && <circle cy={26} r={4} />}
            </g>)}
          </g>
        </svg>
      </div>
      <p id={descriptionId}>Drag or use arrow keys to pan. Use the zoom controls or + and −. Home fits all.
        {' '}Line crossings have no electrical meaning. Use the table to read connections or edit with the keyboard.</p>
    </> : <p>No components or intended connections in the saved design.</p>}
  </section>;
}

function Rules({ rules }: { rules: Rule[] }): React.ReactElement {
  const actionable = rules.filter(rule => rule.outcome === 'fail' || rule.outcome === 'not-checked');
  if (!actionable.length) return <p>No failing or incomplete rules in this scope.</p>;
  return <ul>{actionable.map((rule, index) => <li key={rule.ruleId + ':' + index}>
    <strong>{rule.outcome === 'not-checked' ? 'Unknown' : rule.severity}</strong>
    {' · '}{rule.ruleId} · {rule.explanation}
    {rule.affectedIds.length > 0 && <details><summary>Affected IDs and sources</summary>
      <p>{rule.affectedIds.join(', ')}</p>
      {rule.sourceFacts.length > 0 && <p>{rule.sourceFacts.join(', ')}</p>}
    </details>}
  </li>)}</ul>;
}

function DefinitionSelect({ value, set, catalog }: {
  value: Definition | null; set: (value: Definition | null) => void; catalog: WiringSnapshot['catalog'];
}): React.ReactElement {
  const selected = value ? catalog.findIndex(item => item.definitionId === value.definitionId && item.definitionVersion === value.definitionVersion) : -1;
  return <label>Exact definition <select value={selected < 0 ? '' : String(selected)} onChange={event => {
    const item = event.currentTarget.value === '' ? undefined : catalog[Number(event.currentTarget.value)];
    set(item ? { definitionId: item.definitionId, definitionVersion: item.definitionVersion } : null);
  }}>
    <option value="">Unresolved</option>
    {catalog.map((item, index) => <option value={index} key={item.definitionId + '@' + item.definitionVersion}>
      {item.label} · {item.definitionVersion}
    </option>)}
  </select></label>;
}

function EndpointEditor({ snapshot, members, set }: {
  snapshot: WiringSnapshot; members: Endpoint[]; set: (members: Endpoint[]) => void;
}): React.ReactElement {
  function change(index: number, member: Endpoint): void {
    set(members.map((item, position) => position === index ? member : item));
  }
  return <table className="rw-wiring-table">
    <caption>Net endpoints</caption>
    <thead><tr><th scope="col">Component</th><th scope="col">Pin</th><th scope="col">Action</th></tr></thead>
    <tbody>{members.map((member, index) => {
      const pins = snapshot.pins[member.componentId] ?? [];
      const hasPin = pins.some(pin => pin.pinId === member.pinId || pin.aliases.includes(member.pinId));
      return <tr key={index}>
        <td><select aria-label={'Endpoint ' + (index + 1) + ' component'} value={member.componentId} onChange={event =>
          change(index, { componentId: event.currentTarget.value, pinId: '' })}>
          <option value="">Select component</option>
          {member.componentId && !snapshot.parts.some(part => part.componentId === member.componentId) &&
            <option value={member.componentId}>Missing component {member.componentId}</option>}
          {snapshot.parts.map(part => <option key={part.componentId} value={part.componentId}>{part.label}</option>)}
        </select></td>
        <td><select aria-label={'Endpoint ' + (index + 1) + ' pin'} value={member.pinId} disabled={!member.componentId}
          onChange={event => change(index, { ...member, pinId: event.currentTarget.value })}>
          <option value="">Select pin</option>
          {member.pinId && !hasPin && <option value={member.pinId}>Unavailable {member.pinId}</option>}
          {pins.map(pin => <optgroup key={pin.pinId} label={pin.label}>
            <option value={pin.pinId}>{pin.label} ({pin.pinId})</option>
            {pin.aliases.filter(alias => alias !== pin.pinId).map(alias =>
              <option key={alias} value={alias}>{alias} · alias for {pin.pinId}</option>)}
          </optgroup>)}
        </select></td>
        <td><button type="button" aria-label={'Remove endpoint ' + (index + 1)}
          onClick={() => set(members.filter((_, position) => position !== index))}>Remove</button></td>
      </tr>;
    })}</tbody>
  </table>;
}

function EditForm({ snapshot, draft, update, close, submit, busy, available }: {
  snapshot: WiringSnapshot; draft: Draft; update: (edit: WiringEdit) => void; close: () => void; submit: () => void;
  busy: boolean; available: boolean;
}): React.ReactElement {
  const { edit } = draft;
  const stale = !sameStamp(draft.stamp, snapshot.stamp);
  const valid = 'label' in edit && edit.kind !== 'set-net' ? !!edit.label.trim()
    : edit.kind !== 'set-net' || edit.members.length >= 2 && edit.members.every(member => member.componentId && member.pinId);
  const canReview = valid && !stale && available && !busy;
  return <form className="rw-wiring-editor" aria-label="Wiring edit draft" onSubmit={event => { event.preventDefault(); if (canReview) submit(); }}>
    <fieldset disabled={busy}>
      <legend>Design draft</legend>
      {'label' in edit && <label>{edit.kind === 'set-net' ? 'Net label' : 'Component name'}
        <input maxLength={256} value={edit.label} onChange={event => update({ ...edit, label: event.currentTarget.value })} />
      </label>}
      {'definition' in edit && <DefinitionSelect catalog={snapshot.catalog} value={edit.definition} set={definition => update({ ...edit, definition })} />}
      {edit.kind === 'set-net' && <>
        <EndpointEditor snapshot={snapshot} members={edit.members} set={members => update({ ...edit, members })} />
        <button type="button" disabled={edit.members.length >= 1000}
          onClick={() => update({ ...edit, members: [...edit.members, { componentId: '', pinId: '' }] })}>Add endpoint</button>
      </>}
      {edit.kind === 'remove-part' && <label>
        <input type="checkbox" checked={edit.removeBindings} onChange={event => update({ ...edit, removeBindings: event.currentTarget.checked })} />
        Include this component’s source associations in the review
      </label>}
      {stale && <p role="status">The saved design changed. This draft is retained at revision {draft.stamp.projectRevision}. Start a fresh draft to use the new revision.</p>}
      <div className="rw-wiring-actions">
        <button type="submit" disabled={!canReview}>Review change</button>
        <button type="button" onClick={close}>Discard draft</button>
      </div>
    </fieldset>
  </form>;
}

function PartFacts({ detail }: { detail: PartDetail | null }): React.ReactElement {
  if (!detail) return <p>Exact definition unavailable. Compatibility remains unknown where facts are missing.</p>;
  return <>
    <p>{detail.model} · {detail.classification}</p>
    {detail.facts.length > 0 && <dl>{detail.facts.map(fact => <React.Fragment key={fact.label}>
      <dt>{fact.label}</dt>
      <dd>{fact.value === null ? 'Unknown' + (fact.unknownReason ? ' · ' + fact.unknownReason : '') : fact.value + ' ' + fact.unit}
        {' · '}{fact.classification} · {fact.reviewStatus} · {fact.conditions} · {fact.applicability} · {fact.sourceId}</dd>
    </React.Fragment>)}</dl>}
    <details><summary>Definition sources</summary><ul>{detail.sources.map(source => <li key={source.sourceId}>
      {source.sourceId} · {source.location} · {source.reviewStatus}<br />
      {/^(https?):\/\//i.test(source.uri)
        ? <a href={source.uri} target="_blank" rel="noreferrer">{source.uri}</a>
        : source.uri}
    </li>)}</ul></details>
  </>;
}

export function RoboticsWiringPanel({ service, active, currentSketch, openModels }: Props): React.ReactElement {
  const scope = currentSketch();
  const [saved, setSaved] = React.useState<{ scope: string; snapshot: WiringSnapshot }>();
  const [selected, setSelected] = React.useState<{ scope: string; projectId: string; subject: Subject }>();
  const [mode, setMode] = React.useState<'diagram' | 'table'>('diagram');
  const [detail, setDetail] = React.useState<{ id: string; stamp: Stamp; value: PartDetail | null }>();
  const [retainedDraft, setDraft] = React.useState<Draft>();
  const [retainedReview, setReview] = React.useState<Review>();
  const [query, search] = React.useState('');
  const [identity, filter] = React.useState('all');
  const [problem, setProblem] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [available, setAvailable] = React.useState(false);
  const running = React.useRef(false);
  const reviewHeading = React.useRef<HTMLHeadingElement>(null);
  const scopeGeneration = React.useRef<{ scope: string | undefined; sequence: number }>({ scope, sequence: 0 });
  if (scopeGeneration.current.scope !== scope) {
    scopeGeneration.current = { scope, sequence: scopeGeneration.current.sequence + 1 };
  }
  const data = saved?.scope === scope ? saved?.snapshot : undefined;
  const draft = retainedDraft?.scope === scope ? retainedDraft : undefined;
  const review = retainedReview?.scope === scope ? retainedReview : undefined;

  async function run(work: (request: (action: WiringAction) => Promise<Exclude<Awaited<ReturnType<RoboticsWiringService['request']>>, { kind: 'error' }>>) => Promise<void>): Promise<void> {
    if (running.current || !scope || currentSketch() !== scope) return;
    const generation = scopeGeneration.current.sequence;
    const isCurrent = () => generation === scopeGeneration.current.sequence && currentSketch() === scope;
    running.current = true;
    setBusy(true);
    setProblem('');
    setStatus('');
    try {
      await work(async action => {
        if (!isCurrent()) throw Error('The active sketch changed.');
        const reply = await service.request({ schemaVersion: 1, sketchUri: scope, ...action });
        if (!isCurrent()) throw Error('The active sketch changed.');
        if (!isWiringReply(reply)) throw Error('Wiring response is invalid.');
        if (reply.kind === 'error') throw Error(reply.message);
        return reply;
      });
    } catch (error) {
      if (isCurrent()) setProblem(notice(error));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function refresh(): void {
    if (!scope) return;
    void run(async request => {
      setAvailable(false);
      const reply = await request({ action: 'snapshot' });
      if (reply.kind !== 'snapshot') throw Error('Expected the saved design snapshot.');
      setSaved({ scope, snapshot: reply.snapshot });
      setAvailable(true);
    });
  }
  React.useEffect(() => {
    if (scope && active) refresh();
    // Workspace switches invalidate the old reply even when Theia has not published new roots yet.
  }, [scope, active]);
  React.useEffect(() => {
    if (active && review) reviewHeading.current?.focus();
  }, [review?.review.previewId, active]);

  if (!scope) return <section aria-label="Parts and wiring" hidden={!active}><p>Open a managed sketch to view its intended wiring.</p></section>;
  if (!data) return <section aria-label="Parts and wiring" hidden={!active}>
    <h3>Parts and wiring</h3>
    {problem && <p role="alert">{problem}</p>}
    <button type="button" onClick={refresh} disabled={busy}>{busy ? 'Loading design…' : 'Load saved design'}</button>
  </section>;

  const snapshot = data;
  const selection = selected?.scope === scope && selected.projectId === snapshot.stamp.projectId ? selected.subject : undefined;
  function select(subject: Subject | undefined): void {
    setSelected(subject && scope ? { scope, projectId: snapshot.stamp.projectId, subject } : undefined);
  }
  const part = selection?.kind === 'component' ? snapshot.parts.find(part => part.componentId === selection.id) : undefined;
  const net = selection?.kind === 'net' ? snapshot.nets.find(net => net.netId === selection.id) : undefined;
  const parts = snapshot.parts.filter(part => {
    const name = snapshot.catalog.find(item => item.definitionId === part.definition?.definitionId &&
      item.definitionVersion === part.definition?.definitionVersion)?.label;
    return (identity === 'all' || (identity === 'unresolved') === !name) &&
      [part.label, name, part.role, part.componentId].some(value => value?.toLowerCase().includes(query.toLowerCase()));
  });
  const editable = available && !busy && !draft && !review;
  const startEdit = (edit: WiringEdit) => { setProblem(''); setStatus(''); setDraft({ scope, stamp: snapshot.stamp, edit }); };
  const scopedRules = selection ? snapshot.rules.filter(rule => rule.affectedIds.includes(selection.id)) : snapshot.rules;
  const observations = selection
    ? snapshot.observations.filter(item => item.subjectIds.includes(selection.id))
    : snapshot.observations;
  return <section className="rw-wiring" aria-label="Parts and wiring" hidden={!active} aria-busy={busy}>
    <h3>Parts and wiring</h3>
    <p>{snapshot.name} · Intended wiring · Revision {snapshot.stamp.projectRevision}</p>
    {problem && <p role="alert">{problem}</p>}
    {status && <p role="status">{status}</p>}
    {!available && !busy && <p>Showing the last loaded revision. Refresh the saved design to resume editing.</p>}
    <div className="rw-wiring-actions">
      <button type="button" onClick={refresh} disabled={busy}>Refresh saved design</button>
      <button type="button" disabled={!editable} onClick={() => startEdit({ kind: 'add-part', label: '', definition: null })}>Add component</button>
      <button type="button" disabled={!editable || !snapshot.parts.length} onClick={() => startEdit({
        kind: 'set-net', netId: null, label: '', members: [{ componentId: '', pinId: '' }, { componentId: '', pinId: '' }],
      })}>New net</button>
      {snapshot.canUndo && <button type="button" disabled={!editable} onClick={() => startEdit({ kind: 'undo' })}>Undo last wiring change</button>}
    </div>
    <div className="rw-wiring-actions" role="group" aria-label="Wiring view">
      <button type="button" aria-pressed={mode === 'diagram'} onClick={() => setMode('diagram')}>Diagram</button>
      <button type="button" aria-pressed={mode === 'table'} onClick={() => setMode('table')}>Table</button>
    </div>
    <WiringDiagram key={scope + ':' + snapshot.stamp.projectId} snapshot={snapshot} selection={selection}
      select={select} hidden={!active || mode !== 'diagram'} />
    <div className="rw-wiring-lists" hidden={mode !== 'table'}>
      <div>
        <div className="rw-wiring-actions">
          <label>Search components <input type="search" value={query} onChange={event => search(event.currentTarget.value)} /></label>
          <label>Identity <select value={identity} onChange={event => filter(event.currentTarget.value)}>
            <option value="all">All parts</option><option value="resolved">Defined parts</option><option value="unresolved">Unresolved</option>
          </select></label>
        </div>
        <table className="rw-wiring-table">
          <caption>Components</caption>
          <thead><tr><th scope="col">Name</th><th scope="col">Model</th><th scope="col">Role</th><th scope="col">Validation</th></tr></thead>
          <tbody>{parts.map(part => {
            const model = snapshot.catalog.find(item => item.definitionId === part.definition?.definitionId &&
              item.definitionVersion === part.definition?.definitionVersion);
            const rules = snapshot.rules.filter(rule => rule.affectedIds.includes(part.componentId));
            const validation = rules.some(blocking) ? 'Error' : rules.some(rule => rule.outcome === 'fail') ? 'Warning'
              : !model || rules.some(rule => rule.outcome === 'not-checked') ? 'Unknown' : 'No known issue';
            return <tr key={part.componentId}>
              <td><button type="button" aria-pressed={selection?.kind === 'component' && selection.id === part.componentId}
                onClick={() => select({ kind: 'component', id: part.componentId })}>{part.label}</button></td>
              <td>{model?.label ?? unknownPart}</td><td>{part.role ?? '—'}</td><td>{validation}</td>
            </tr>;
          })}</tbody>
        </table>
        {!parts.length && <p>{snapshot.parts.length ? 'No matching components.' : 'No components in the saved design.'}</p>}
      </div>
      <div>
        <table className="rw-wiring-table">
          <caption>Intended connections</caption>
          <thead><tr><th scope="col">Net</th><th scope="col">Endpoints</th></tr></thead>
          <tbody>{snapshot.nets.map(net => <tr key={net.netId}>
            <td><button type="button" aria-pressed={selection?.kind === 'net' && selection.id === net.netId}
              onClick={() => select({ kind: 'net', id: net.netId })}>{netName(net)}</button></td>
            <td><ul>{net.members.map((endpoint, index) => <li key={endpoint.componentId + ':' + endpoint.pinId + ':' + index}>
              <EndpointName endpoint={endpoint} snapshot={snapshot} />
            </li>)}</ul></td>
          </tr>)}</tbody>
        </table>
        {!snapshot.nets.length && <p>No intended connections in the saved design.</p>}
      </div>
    </div>
    {part && <section aria-label="Selected component">
      <h4>{part.label}</h4>
      <p>Component ID <code>{part.componentId}</code>{part.definition &&
        <> · {part.definition.definitionId}@{part.definition.definitionVersion}</>}</p>
      {part.notes && <p>{part.notes}</p>}
      <ul>{snapshot.pins[part.componentId].map(pin => <li key={pin.pinId}>
        {pin.label} · {pin.pinId}{pin.aliases.length ? ' · Aliases ' + pin.aliases.join(', ') : ''} · {pin.electricalType}
        {pin.modes.length ? ' · ' + pin.modes.join(', ') : ''}
      </li>)}</ul>
      <div className="rw-wiring-actions">
        <button type="button" disabled={!available || busy} onClick={() => void run(async request => {
          const reply = await request({ action: 'inspect', stamp: snapshot.stamp, componentId: part.componentId });
          if (reply.kind !== 'detail' || reply.componentId !== part.componentId || !sameStamp(reply.stamp, snapshot.stamp)) {
            throw Error('Component details arrived for another design.');
          }
          setDetail({ id: part.componentId, stamp: reply.stamp, value: reply.detail });
        })}>Inspect definition facts</button>
        <button type="button" disabled={!editable} onClick={() => startEdit({ kind: 'rename-part', componentId: part.componentId, label: part.label })}>Rename component</button>
        <button type="button" disabled={!editable} onClick={() => startEdit({ kind: 'set-definition', componentId: part.componentId, definition: part.definition })}>Change definition</button>
        <button type="button" disabled={!editable} onClick={() => startEdit({ kind: 'remove-part', componentId: part.componentId, removeBindings: false })}>Remove component</button>
      </div>
      {detail?.id === part.componentId && sameStamp(detail.stamp, snapshot.stamp) && <PartFacts detail={detail.value} />}
    </section>}
    {net && <section aria-label="Selected connection">
      <h4>{netName(net)}</h4>
      <p>Net ID <code>{net.netId}</code></p>
      <ul>{net.members.map((endpoint, index) => <li key={endpoint.componentId + ':' + endpoint.pinId + ':' + index}>
        <EndpointName endpoint={endpoint} snapshot={snapshot} />
      </li>)}</ul>
      <div className="rw-wiring-actions">
        <button type="button" disabled={!editable} onClick={() => startEdit({
          kind: 'set-net', netId: net.netId, label: net.label ?? '', members: net.members,
        })}>Edit endpoints</button>
        <button type="button" disabled={!editable} onClick={() => startEdit({ kind: 'remove-net', netId: net.netId })}>Remove net</button>
      </div>
    </section>}
    {selection && !part && !net && <p>The selected item is absent from the saved revision.</p>}
    <details><summary>Design validation</summary><Rules rules={scopedRules} /></details>
    <details><summary>Physical observations ({observations.length})</summary>
      <p>Physical observations come from separately recorded procedures. Design rules evaluate intended connections.</p>
      {observations.length === 0 && <p>No physical observations for this scope.</p>}
      <ul>{observations.map(item => <li key={item.observationId}>
        <strong>{item.applicability === 'stale' ? 'Stale' : 'Current'}</strong> · {item.basis} · {item.result}
        {' · '}revision {item.projectRevision} · <time dateTime={item.observedAt}>{item.observedAt}</time>
        <p>{item.procedure}</p><p>{item.note}</p>
      </li>)}</ul>
    </details>
    {draft && !review && <EditForm snapshot={snapshot} draft={draft} busy={busy} available={available}
      update={edit => setDraft({ ...draft, edit })} close={() => setDraft(undefined)} submit={() => void run(async request => {
        const reply = await request({ action: 'review', stamp: draft.stamp, edit: draft.edit });
        if (reply.kind !== 'review' || !sameStamp(reply.stamp, draft.stamp)) throw Error('Review arrived for another design.');
        setReview({ scope, stamp: reply.stamp, review: reply.review });
      })} />}
    {review && <section className="rw-wiring-editor" aria-label="Review intended wiring">
      <h4 ref={reviewHeading} tabIndex={-1}>Review intended wiring</h4>
      <p>Base revision {review.stamp.projectRevision}</p>
      {review.review.changes.length ? <ul>{review.review.changes.map((change, index) => <li key={index}>{change}</li>)}</ul>
        : <p>No design change in this review.</p>}
      {review.review.invalidatesObservations && <p>Physical observations from earlier revisions will be marked stale.</p>}
      {!sameStamp(review.stamp, snapshot.stamp) && <p role="status">Review is stale. Discard it before editing the refreshed design.</p>}
      <Rules rules={review.review.rules} />
      <div className="rw-wiring-actions">
        <button type="button" disabled={busy || !available || !sameStamp(review.stamp, snapshot.stamp) || review.review.rules.some(blocking)}
          onClick={() => void run(async request => {
            if (manifestEditorOpen(snapshot.manifestUri, openModels())) {
              throw Error('Save or preserve any native manifest draft and close its editors before committing.');
            }
            const reply = await request({ action: 'commit', stamp: review.stamp, previewId: review.review.previewId });
            if (reply.kind !== 'committed' || reply.stamp.projectId !== review.stamp.projectId ||
                reply.stamp.projectRevision !== review.stamp.projectRevision + Number(review.review.invalidatesObservations)) {
              throw Error('Commit status was not confirmed. Refresh the saved design before retrying.');
            }
            setDraft(undefined);
            setReview(undefined);
            setAvailable(false);
            setStatus('Reviewed design recorded at revision ' + reply.stamp.projectRevision + '.');
            const fresh = await request({ action: 'snapshot' });
            if (fresh.kind !== 'snapshot') throw Error('Refresh the saved design to continue.');
            setSaved({ scope, snapshot: fresh.snapshot });
            setAvailable(true);
          })}>Commit reviewed design</button>
        <button type="button" disabled={busy} onClick={() => void run(async request => {
          // Invalidate the server preview when possible; local discard remains available after a failed or expired preview.
          setReview(undefined);
          await request({ action: 'discard', stamp: review.stamp, previewId: review.review.previewId });
        })}>Return to draft</button>
      </div>
    </section>}
  </section>;
}
