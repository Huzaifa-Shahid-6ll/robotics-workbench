import * as React from '@theia/core/shared/react';
import {
  citationOf, documentSuffix, isCitation,
  type Attachment, type Citation, type DocumentPage, type DocumentVersion, type Intent, type Passage,
} from '../common/robotics-engineering-protocol';
import type { WorkspaceActions } from './robotics-engineering';

const versionKey = (version: Pick<DocumentVersion, 'artifactSha256' | 'extractorVersion'>) =>
  `${version.artifactSha256}:${version.extractorVersion}`;
const citationKey = (citation: Citation) => `${citation.documentId}:${citation.artifactSha256}:${citation.extractorVersion}:${citation.page}:${citation.textRange ?? citation.region ?? ''}`;

export function RoboticsDatasheets({ actions }: { actions: WorkspaceActions }): React.ReactElement {
  const { run, busy, refreshKey } = actions;
  const [attachments, setAttachments] = React.useState<Attachment[]>([]);
  const [documentId, setDocumentId] = React.useState('');
  const [selectedVersion, setSelectedVersion] = React.useState('');
  const [currentPage, setPage] = React.useState<DocumentPage>();
  const [query, setQuery] = React.useState('');
  const [includeHistory, setIncludeHistory] = React.useState(false);
  const [search, setSearch] = React.useState<{ passages: Passage[]; omitted: number }>();
  const [showCitation, setShowCitation] = React.useState(false);
  const [citationDraft, setCitationDraft] = React.useState('');
  const [citationError, setCitationError] = React.useState(false);
  const [destination, setDestination] = React.useState('');
  const [zoom, setZoom] = React.useState(100);
  const [listChecked, setListChecked] = React.useState(false);
  const attachment = attachments.find(item => item.documentId === documentId) ?? attachments[0];
  const recentVersions = attachment?.versions.slice().reverse();
  const version = attachment?.versions.find(item => versionKey(item) === selectedVersion) ??
    recentVersions?.find(item => item.artifactSha256 === attachment?.currentSha256) ?? recentVersions?.[0];

  const refresh = React.useCallback(() => {
    void run({ action: 'documents' }).then(reply => {
      if (reply?.kind === 'documents') {
        setAttachments(reply.attachments);
        setListChecked(true);
      }
    });
  }, [run]);
  React.useEffect(refresh, [refresh, refreshKey]);

  function open(citation: Citation): void {
    setPage(undefined);
    setShowCitation(false);
    void run({ action: 'page', citation: citationOf(citation) }).then(reply => {
      if (reply?.kind === 'page') {
        setDocumentId(reply.page.citation.documentId);
        setSelectedVersion(versionKey(reply.page.citation));
        setPage(reply.page);
      }
    });
  }
  function usePage(number: number): void {
    if (attachment && version && number > 0 && number <= version.pageCount) {
      open({ documentId: attachment.documentId, artifactSha256: version.artifactSha256, extractorVersion: version.extractorVersion, page: number });
    }
  }
  function movePage(number: number): void {
    if (!currentPage || number < 1 || number > currentPage.pageCount) return;
    const { documentId, artifactSha256, extractorVersion } = currentPage.citation;
    open({ documentId, artifactSha256, extractorVersion, page: number });
  }
  function submitCitation(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setCitationError(false);
    try {
      const value: unknown = JSON.parse(citationDraft);
      if (!isCitation(value)) throw new Error('Invalid citation.');
      open(value);
    } catch {
      setCitationError(true);
    }
  }
  function submitSearch(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setSearch(undefined);
    void run({ action: 'search', query, includeHistory }).then(reply => {
      if (reply?.kind === 'search') setSearch(reply);
    });
  }
  function act(intent: Intent): void { void run(intent); }

  return <section className="rw-engineering" aria-label="Documents workspace">
    <div className="rw-spike-actions">
      <button type="button" disabled={busy} onClick={refresh}>Refresh attachments</button>
    </div>
    {listChecked && !attachments.length && <p>Add a PDF or UTF-8 text attachment in workbench.json.</p>}
    {attachment && <>
      <label className="rw-engineering-field">Document
        <select value={attachment.documentId} disabled={busy} onChange={event => {
          setDocumentId(event.currentTarget.value); setPage(undefined); setSelectedVersion('');
        }}>
          {attachments.map(item => <option key={item.documentId} value={item.documentId}>{item.title}</option>)}
        </select>
      </label>
      <p title={attachment.path}>{attachment.path}{attachment.currentSha256 ? '' : ' · Saved source unavailable'}</p>
      {attachment.currentSha256 && !attachment.versions.some(item => item.artifactSha256 === attachment.currentSha256) &&
        <button type="button" disabled={busy || !actions.revision} onClick={() => act({
          action: 'ingest', documentId: attachment.documentId, artifactSha256: attachment.currentSha256!,
          revision: actions.revision, requestId: crypto.randomUUID(),
        })}>Index current saved source</button>}
      {version ? <>
        <label className="rw-engineering-field">Retained version
          <select value={versionKey(version)} disabled={busy} onChange={event => {
            setSelectedVersion(event.currentTarget.value); setPage(undefined);
          }}>
            {attachment.versions.map(item => <option key={versionKey(item)} value={versionKey(item)}>
              {item.artifactSha256 === attachment.currentSha256 ? 'Current bytes' : 'Historical'} · {item.attachedAt} · {item.artifactSha256.slice(0, 12)}
            </option>)}
          </select>
        </label>
        <p>SHA-256 <code>{version.artifactSha256}</code><br />Extractor {version.extractorVersion}</p>
        {version.status !== 'extracted' &&
          <p role="status">{version.status === 'no-text-layer' ? 'No searchable text layer is available.' : 'Extraction unavailable. The exact original is retained.'}</p>}
        {version.pageCount > 0 && <button type="button" disabled={busy} onClick={() => usePage(1)}>Open page 1</button>}
        <details>
          <summary>Save retained original</summary>
          <p>Choose a new project file beginning with <code>engineering-</code> and ending in {documentSuffix(version.mediaType)}.</p>
          <label className="rw-engineering-field">New file name
            <input disabled={busy} maxLength={160} value={destination} onChange={event => setDestination(event.currentTarget.value)} />
          </label>
          <button type="button" disabled={busy || !destination || !actions.revision} onClick={() => act({
            action: 'prepare', revision: actions.revision, handoff: {
              kind: 'saveOriginal', documentId: attachment.documentId, artifactSha256: version.artifactSha256,
              mediaType: version.mediaType, destination,
            },
          })}>Review original export</button>
        </details>
      </> : <p>No retained version is available.</p>}
    </>}
    <form onSubmit={submitSearch}>
      <label className="rw-engineering-field">Search document text
        <input disabled={busy} value={query} maxLength={256} onChange={event => setQuery(event.currentTarget.value)} />
      </label>
      <label><input type="checkbox" checked={includeHistory}
        onChange={event => setIncludeHistory(event.currentTarget.checked)} /> Include historical versions</label>
      {' '}<button type="submit" disabled={busy || !query.trim()}>Search</button>
    </form>
    <details>
      <summary>Open an exact citation</summary>
      <form onSubmit={submitCitation}>
        <label className="rw-engineering-field">Citation
          <textarea value={citationDraft} rows={4} maxLength={2048} onChange={event => setCitationDraft(event.currentTarget.value)} />
        </label>
        <button type="submit" disabled={busy || !citationDraft.trim()}>Open cited page</button>
        {citationError && <p role="alert">Paste a Workbench citation with a document ID, source hash, extractor version, and page.</p>}
      </form>
    </details>
    {search && <section aria-label="Document search results">
      {search.passages.length === 0 ? <p>No indexed passages matched. Scanned or unavailable text is excluded.</p> : <ul>
        {search.passages.map(passage => <li key={citationKey(passage)}>
          <button type="button" disabled={busy} onClick={() => open(passage)}>
            {attachments.find(item => item.documentId === passage.documentId)?.title ?? 'Retained document'}
            {' · Page '}{passage.page}{' · '}{passage.artifactSha256.slice(0, 12)}
          </button>
          <p>{passage.text}</p>
        </li>)}
      </ul>}
      {search.omitted > 0 && <p>{search.omitted} additional matches omitted. Narrow the search.</p>}
    </section>}
    {currentPage && <section aria-label="Retained document page">
      <p>{currentPage.sourceCurrent && (!listChecked || attachment?.currentSha256 === currentPage.citation.artifactSha256) ? 'Current saved version' : 'Historical version'}
        {' · Page '}{currentPage.citation.page} of {currentPage.pageCount}
        {currentPage.citation.printedPageLabel && ` · Printed label ${currentPage.citation.printedPageLabel}`}</p>
      <div className="rw-spike-actions">
        <button type="button" disabled={busy || currentPage.citation.page <= 1} onClick={() => movePage(currentPage.citation.page - 1)}>Previous page</button>
        <button type="button" disabled={busy || currentPage.citation.page >= currentPage.pageCount}
          onClick={() => movePage(currentPage.citation.page + 1)}>Next page</button>
        <button type="button" aria-expanded={showCitation} onClick={() => setShowCitation(!showCitation)}>Show citation to copy</button>
      </div>
      {showCitation && <label className="rw-engineering-field">Exact citation
        <textarea readOnly rows={4} value={JSON.stringify(citationOf(currentPage.citation))} onFocus={event => event.currentTarget.select()} />
      </label>}
      {currentPage.image && <>
        <label className="rw-engineering-field">Page zoom
          <select value={zoom} onChange={event => setZoom(Number(event.currentTarget.value))}>
            {[75, 100, 125, 150, 200].map(size => <option key={size} value={size}>{size}%</option>)}
          </select>
        </label>
        <div className="rw-engineering-preview" tabIndex={0} aria-label="Scrollable page image">
          <img src={currentPage.image.dataUrl} alt={`Original document page ${currentPage.citation.page}`} style={{ width: `${zoom}%` }} />
        </div>
      </>}
      {currentPage.text && <details open={!currentPage.image}>
        <summary>Extracted page text</summary><pre>{currentPage.text}</pre>
      </details>}
      <p>Applicability {currentPage.citation.applicability}.</p>
      {currentPage.limitations.map((item, index) => <p key={index}>{item}</p>)}
    </section>}
  </section>;
}
