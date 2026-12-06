import { AbstractViewContribution, bindViewContribution } from '@theia/core/lib/browser/shell/view-contribution';
import { ReactWidget } from '@theia/core/lib/browser/widgets/react-widget';
import { WidgetFactory } from '@theia/core/lib/browser/widget-manager';
import { WebSocketConnectionProvider } from '@theia/core/lib/browser/messaging/ws-connection-provider';
import { ThemeService } from '@theia/core/lib/browser/theming';
import { CommandRegistry } from '@theia/core/lib/common/command';
import { MenuModelRegistry } from '@theia/core/lib/common/menu';
import { ResourceResolver } from '@theia/core/lib/common/resource';
import URI from '@theia/core/lib/common/uri';
import { inject, injectable, interfaces, postConstruct } from '@theia/core/shared/inversify';
import * as React from '@theia/core/shared/react';
import { MonacoTextModelService } from '@theia/monaco/lib/browser/monaco-text-model-service';
import { WorkspaceService } from '@theia/workspace/lib/browser/workspace-service';
import { isRoboticsStatus, RoboticsStatus, RoboticsStatusService, roboticsStatusPath } from '../common/robotics-protocol';
import { RoboticsAgentService, roboticsAgentPath } from '../common/robotics-agent-protocol';
import { RoboticsEngineeringService, roboticsEngineeringPath } from '../common/robotics-engineering-protocol';
import { RoboticsWiringService, roboticsWiringPath } from '../common/robotics-wiring-protocol';
import { RoboticsTelemetryService, roboticsTelemetryPath } from '../common/robotics-telemetry-protocol';
import { RoboticsRecoveryService, roboticsRecoveryPath } from '../common/robotics-recovery-protocol';
import { BoardsServiceProvider } from './boards/boards-service-provider';
import { VerifySketch } from './contributions/verify-sketch';
import { DialogService } from './dialog-service';
import { ArduinoMenus } from './menu/arduino-menus';
import { CurrentSketch, SketchesServiceClientImpl } from './sketches-service-client-impl';
import { RoboticsDocuments } from './robotics-documents';
import { documentFileKey, RoboticsDocumentSave } from './robotics-document-save';
import { bindRoboticsShell, RoboticsShell, RoboticsShellNavigation, type RoboticsActivity, isRoboticsActivity } from './robotics-shell';
import { RoboticsAgentPanel } from './robotics-agent-panel';
import { RoboticsEngineeringWorkspace } from './robotics-engineering';
import { RoboticsWiringPanel, wiringSketchUri } from './robotics-wiring-panel';
import { RoboticsTelemetryPanel } from './robotics-telemetry-panel';
import { RoboticsRecoveryPanel } from './robotics-recovery-panel';
import '../../src/browser/robotics-widget.css';
import '../../src/browser/robotics-tokens.css';
import '../../src/browser/robotics-wiring.css';
import '../../src/browser/robotics-telemetry.css';

const widgetId = 'robotics-workbench-status';
const commandId = 'robotics-workbench.open';
const label = 'Robotics Workbench';

@injectable()
class RoboticsWidget extends ReactWidget {
  @inject(RoboticsStatusService) private readonly backend: RoboticsStatusService;
  @inject(BoardsServiceProvider) private readonly boards: BoardsServiceProvider;
  @inject(SketchesServiceClientImpl) private readonly sketches: SketchesServiceClientImpl;
  @inject(VerifySketch) private readonly compile: VerifySketch;
  @inject(CommandRegistry) private readonly commands: CommandRegistry;
  @inject(ThemeService) private readonly themes: ThemeService;
  @inject(RoboticsDocuments) private readonly documents: RoboticsDocuments;
  @inject(RoboticsShell) private readonly navigation: RoboticsShell;
  @inject(RoboticsAgentService) private readonly agents: RoboticsAgentService;
  @inject(RoboticsEngineeringService) private readonly engineering: RoboticsEngineeringService;
  @inject(RoboticsWiringService) private readonly wiring: RoboticsWiringService;
  @inject(RoboticsTelemetryService) private readonly telemetry: RoboticsTelemetryService;
  @inject(RoboticsRecoveryService) private readonly recovery: RoboticsRecoveryService;
  @inject(DialogService) private readonly dialogs: DialogService;
  @inject(MonacoTextModelService) private readonly sourceModels: MonacoTextModelService;
  @inject(WorkspaceService) private readonly workspace: WorkspaceService;

  private activity: RoboticsActivity = 'Code';
  private agentOpen = false;
  private recoveryOpen = false;
  private sketch?: CurrentSketch;
  private draft?: string;
  private status: RoboticsStatus = { state: 'idle' };
  private reviewEnabled = false;
  private reading = false;
  private reconnecting = false;

  @postConstruct()
  protected init(): void {
    this.id = widgetId;
    this.title.label = label;
    this.title.closable = true;
    this.node.tabIndex = 0;
    this.node.setAttribute('aria-label', label);
    this.toDispose.push(this.boards.onBoardsConfigDidChange(() => this.update()));
    this.toDispose.push(this.boards.onBoardListDidChange(() => this.update()));
    this.toDispose.push(this.compile.onDidChangeRoboticsVerify(() => this.update()));
    this.toDispose.push(this.themes.onDidColorThemeChange(() => this.update()));
    this.toDispose.push(this.documents.onChanged(() => this.update()));
    this.toDispose.push(this.workspace.onWorkspaceChanged(() => this.update()));
    this.toDispose.push(this.sketches.onCurrentSketchDidChange(sketch => {
      this.sketch = sketch;
      this.update();
    }));
    void this.sketches.currentSketch().then(sketch => {
      if (!this.isDisposed) {
        this.sketch ??= sketch;
        this.update();
      }
    }).catch(() => {
      if (!this.isDisposed) {
        this.sketch ??= 'invalid';
        this.update();
      }
    });
    const timer = setInterval(() => {
      if (this.isVisible) void this.refresh();
    }, 1500);
    this.toDispose.push({ dispose: () => clearInterval(timer) });
    void this.refresh(true);
    this.update();
  }

  protected override onActivateRequest(): void {
    this.node.focus();
  }

  storeState(): object { return { activity: this.activity, agentOpen: this.agentOpen }; }

  restoreState(state: object): void {
    if (!state || typeof state !== 'object') return;
    if ('activity' in state && isRoboticsActivity(state.activity)) {
      this.activity = state.activity;
    }
    this.agentOpen = 'agentOpen' in state && state.agentOpen === true;
    this.update();
  }

  private hasDirtySource(sketchUri: string): boolean {
    const root = new URI(sketchUri).toString().replace(/\/$/, '').toLowerCase() + '/';
    return this.sourceModels.models.some(model => model.dirty && new URI(model.uri).toString().toLowerCase().startsWith(root));
  }

  private currentWiringSketch = (): string | undefined => wiringSketchUri(
    CurrentSketch.isValid(this.sketch) ? this.sketch.uri : undefined,
    this.workspace.workspace?.resource,
    this.workspace.tryGetRoots().map(root => root.resource),
  );

  private recoveryProjectId(): string | undefined {
    const project = this.status.state === 'ready' ? this.status.managedProject : undefined;
    const workspace = this.workspace.workspace?.resource;
    if (!project || !workspace || workspace.scheme !== 'file' || workspace.authority || workspace.query || workspace.fragment) return undefined;
    const root = documentFileKey(new URI(project.rootUri));
    if (documentFileKey(workspace) !== root ||
      !this.workspace.tryGetRoots().some(({ resource }) => documentFileKey(resource) === root)) return undefined;
    return project.projectId;
  }

  private pickDiagnosticDestination = async (): Promise<string | undefined> => {
    const { canceled, filePath } = await this.dialogs.showSaveDialog({
      title: 'Save reviewed diagnostics',
      defaultPath: 'workbench-diagnostics.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    return canceled ? undefined : filePath;
  };

  private hasDirtyCad(paths: string[]): boolean {
    return this.sourceModels.models.some(model => model.dirty &&
      paths.some(path => new URI(model.uri).path.toString().toLowerCase().endsWith('/' + path.toLowerCase())));
  }

  private async refresh(initial = false): Promise<void> {
    if (this.reading || this.reconnecting) return;
    this.reading = true;
    try {
      const status = await this.backend.status();
      if (this.reconnecting) return;
      this.status = isRoboticsStatus(status) ? status : { state: 'disconnected' };
      if (isRoboticsStatus(status)) this.reviewEnabled = status.state !== 'disabled';
      if (initial && !this.isDisposed && this.status.state === 'idle') void this.connect();
    } catch {
      this.status = { state: 'disconnected' };
    } finally {
      this.reading = false;
      if (!this.isDisposed) this.update();
    }
  }

  private async connect(): Promise<void> {
    this.reconnecting = true;
    this.status = { state: 'starting' };
    this.update();
    try {
      const status = await this.backend.connect();
      this.status = isRoboticsStatus(status) ? status : { state: 'disconnected' };
    } catch {
      this.status = { state: 'disconnected' };
    } finally {
      this.reconnecting = false;
      if (!this.isDisposed) this.update();
    }
  }

  private renderReview(): React.ReactNode {
    const { review, busy, message } = this.documents;
    const button = (label: string, action: () => Promise<void>) =>
      <button type="button" disabled={busy} onClick={() => { void action(); }}>{label}</button>;
    return (
      <section className="rw-review" aria-label="Sketch change review">
        <h3>Sketch change review</h3>
        {!review ? button('Start review of active source tab', async () => {
          this.draft = undefined;
          await this.documents.start();
        }) : <>
          <p>{review.uri.path.base} · {review.effect === 'baseline' ? 'Baseline captured' :
            review.effect === 'proposed' ? 'Proposed edit' : review.effect === 'written' ? 'Observed saved change' :
            review.effect === 'kept' ? 'Kept' : 'Dismissed or reverted'}</p>
          {review.effect === 'baseline' && <>
            <label htmlFor="rw-proposed-source">Proposed source</label>
            <textarea id="rw-proposed-source" rows={6} value={this.draft ?? review.base.text} maxLength={1024 * 1024}
              onChange={event => { this.draft = event.currentTarget.value; this.update(); }} />
            <div className="rw-spike-actions">
              {button('Stage proposal', () => this.documents.stage(this.draft ?? review.base.text))}
              {button('Inspect saved change', () => this.documents.observe())}
            </div>
          </>}
          <div className="rw-spike-actions">
            {review.effect !== 'baseline' && button('Compare retained change', () => this.documents.compare('retained'))}
            {button('Compare editor draft', () => this.documents.compare('editor'))}
            {button('Compare saved file', () => this.documents.compare('saved'))}
            {review.effect === 'proposed' && <>
              {button('Apply to editor', () => this.documents.act('apply'))}
              {button('Dismiss proposal', () => this.documents.act('dismiss'))}
            </>}
            {review.effect === 'written' && <>
              {button('Keep saved change', () => this.documents.act('keep'))}
              {button('Review and revert', () => this.documents.act('revert'))}
            </>}
            {button('End review', () => this.documents.end())}
          </div>
        </>}
        <p role="status">{message}</p>
      </section>
    );
  }

  protected render(): React.ReactNode {
    const { selectedBoard, selectedPort } = this.boards.boardsConfig;
    const detectedPorts = Object.entries(this.boards.detectedPorts);
    const sketch = CurrentSketch.isValid(this.sketch) ? this.sketch : undefined;
    const attempt = this.compile.roboticsVerify;
    const status = this.status;
    const verify = VerifySketch.Commands.VERIFY_SKETCH.id;
    const rawTheme = this.themes.getCurrentTheme().type;
    const theme = rawTheme === 'light' ? 'light' : rawTheme === 'dark' ? 'dark' : 'contrast';
    return (
      <section className="rw-spike" data-rw-theme={theme} aria-label="Arduino and companion status">
        <h2>Robotics Workbench</h2>
        <RoboticsShellNavigation shell={this.navigation} activity={this.activity}
          select={activity => { this.activity = activity; this.update(); }}
          hasTarget={Boolean(sketch && selectedBoard?.fqbn)}>
          <RoboticsWiringPanel service={this.wiring} active={this.activity === 'Hardware'}
            currentSketch={this.currentWiringSketch} openModels={() => this.sourceModels.models} />
          {this.activity === 'Test' && sketch && status.state === 'ready' && status.mode === 'standalone-shared' &&
            <RoboticsTelemetryPanel key={sketch.uri} service={this.telemetry} sketchUri={sketch.uri} />}
          {(this.activity === 'Documents' || this.activity === 'Artifacts') &&
            (sketch && status.state === 'ready' && status.mode === 'standalone-shared'
              ? <RoboticsEngineeringWorkspace key={sketch.uri} activity={this.activity} service={this.engineering}
                sketchUri={sketch.uri} hasDirtyCad={paths => this.hasDirtyCad(paths)} />
              : <p>Open a managed Workbench sketch and connect its companion to use engineering documents and artifacts.</p>)}
        </RoboticsShellNavigation>
        <dl>
          <dt>Sketch</dt><dd>{sketch?.name ?? (this.sketch ? 'No active sketch' : 'Reading sketch…')}</dd>
          <dt>Board</dt><dd>{selectedBoard?.fqbn ?? 'No board selected'}</dd>
          <dt>Port</dt><dd>{selectedPort ? selectedPort.address + ' (' + selectedPort.protocol + ')' : 'No port selected'}</dd>
          {this.reviewEnabled && <>
            <dt>Native discovery</dt>
            <dd>{detectedPorts.length ? <ul>{detectedPorts.map(([key, { port, boards }]) =>
              <li key={key}>{port.address} ({port.protocol}){boards?.length ?
                <ul>{boards.map(board => <li key={board.fqbn}>{board.name} · {board.fqbn}</li>)}</ul> :
                ' · Board unknown'}</li>)}</ul> : 'No native ports detected'}</dd>
          </>}
          <dt>Companion</dt>
          <dd role="status">
            {status.state === 'ready' ? `Ready · PID ${status.pid} · ${status.runtimeVersion}` :
              status.state === 'error' ? status.message :
              { idle: 'Not connected', starting: 'Connecting…', disconnected: 'Disconnected', disabled: 'Disabled' }[status.state]}
          </dd>
          <dt>Latest native Verify</dt>
          <dd role="status">
            {attempt ? <><strong>{attempt.label}</strong><br />
              <span title={attempt.sketchUri}>{sketch?.uri === attempt.sketchUri ? '' : 'Previous sketch: '}{attempt.sketch}</span>
              {' · '}{attempt.fqbn ?? 'No FQBN'}</> : 'No Verify attempt in this window'}
          </dd>
        </dl>
        <div className="rw-spike-actions">
          <button type="button"
            disabled={!sketch || !selectedBoard?.fqbn || attempt?.label === 'Compiling' || !this.commands.isEnabled(verify)}
            onClick={() => { void this.commands.executeCommand(verify).catch(error => console.error(error)); }}>
            Verify sketch
          </button>
          {(status.state === 'error' || status.state === 'disconnected' || status.state === 'idle') &&
            <button type="button" onClick={() => { void this.connect(); }}>Connect companion</button>}
        </div>
        <p>{status.state === 'ready' && status.mode === 'standalone-shared'
          ? 'This managed project shares compile, upload, and serial admission with the companion.'
          : 'Arduino owns native hardware controls. Compiler details appear in Arduino Output and the editor.'}</p>
        {this.reviewEnabled && <>
          <button type="button" aria-expanded={this.recoveryOpen} onClick={() => { this.recoveryOpen = !this.recoveryOpen; this.update(); }}>
            {this.recoveryOpen ? 'Hide setup and recovery' : 'Setup and recovery'}
          </button>
          {this.recoveryOpen && <RoboticsRecoveryPanel service={this.recovery} projectId={this.recoveryProjectId()}
            pickDiagnosticDestination={this.pickDiagnosticDestination} onReconnect={() => { void this.refresh(); }} />}
        </>}
        {this.reviewEnabled && sketch && <>
          <button type="button" aria-expanded={this.agentOpen} onClick={() => { this.agentOpen = !this.agentOpen; this.update(); }}>
            {this.agentOpen ? 'Hide agent' : 'Show agent'}
          </button>
          {this.agentOpen && <RoboticsAgentPanel key={sketch.uri} sketchUri={sketch.uri} service={this.agents}
            documents={this.documents} hasDirtySource={() => this.hasDirtySource(sketch.uri)} />}
        </>}
        {this.reviewEnabled && this.renderReview()}
      </section>
    );
  }
}

@injectable()
class RoboticsView extends AbstractViewContribution<RoboticsWidget> {
  constructor() {
    super({ widgetId, widgetName: label, defaultWidgetOptions: { area: 'right' }, toggleCommandId: commandId,
      toggleKeybinding: 'CtrlCmd+Alt+Shift+W' });
  }

  override registerMenus(menus: MenuModelRegistry): void {
    menus.registerMenuAction(ArduinoMenus.TOOLS__MAIN_GROUP, { commandId, label });
  }
}

export function bindRoboticsFrontend(bind: interfaces.Bind): void {
  bindRoboticsShell(bind);
  bind(RoboticsDocumentSave).toSelf().inSingletonScope();
  bind(RoboticsDocuments).toSelf().inSingletonScope();
  bind(ResourceResolver).toService(RoboticsDocuments);
  bind(RoboticsStatusService).toDynamicValue(({ container }) =>
    WebSocketConnectionProvider.createProxy<RoboticsStatusService>(container, roboticsStatusPath)
  ).inSingletonScope();
  bind(RoboticsAgentService).toDynamicValue(({ container }) =>
    WebSocketConnectionProvider.createProxy<RoboticsAgentService>(container, roboticsAgentPath)
  ).inSingletonScope();
  bind(RoboticsEngineeringService).toDynamicValue(({ container }) =>
    WebSocketConnectionProvider.createProxy<RoboticsEngineeringService>(container, roboticsEngineeringPath)
  ).inSingletonScope();
  bind(RoboticsWiringService).toDynamicValue(({ container }) =>
    WebSocketConnectionProvider.createProxy<RoboticsWiringService>(container, roboticsWiringPath)
  ).inSingletonScope();
  bind(RoboticsTelemetryService).toDynamicValue(({ container }) =>
    WebSocketConnectionProvider.createProxy<RoboticsTelemetryService>(container, roboticsTelemetryPath)
  ).inSingletonScope();
  bind(RoboticsRecoveryService).toDynamicValue(({ container }) =>
    WebSocketConnectionProvider.createProxy<RoboticsRecoveryService>(container, roboticsRecoveryPath)
  ).inSingletonScope();
  bind(RoboticsWidget).toSelf();
  bindViewContribution(bind, RoboticsView);
  bind(WidgetFactory).toDynamicValue(({ container }) => ({
    id: widgetId,
    createWidget: () => container.get(RoboticsWidget),
  })).inSingletonScope();
}
