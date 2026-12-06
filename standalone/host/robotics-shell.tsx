import { FrontendApplicationContribution } from '@theia/core/lib/browser/frontend-application-contribution';
import { PreferenceContribution, PreferenceScope, PreferenceService } from '@theia/core/lib/browser/preferences';
import { ApplicationShell } from '@theia/core/lib/browser/shell/application-shell';
import { BuiltinThemeProvider, ThemeService } from '@theia/core/lib/browser/theming';
import { CommandRegistry } from '@theia/core/lib/common/command';
import { DisposableCollection } from '@theia/core/lib/common/disposable';
import { inject, injectable, interfaces } from '@theia/core/shared/inversify';
import * as React from '@theia/core/shared/react';
import { EditorManager } from '@theia/editor/lib/browser/editor-manager';
import { BoardsServiceProvider } from './boards/boards-service-provider';
import { VerifySketch } from './contributions/verify-sketch';
import { ArduinoThemes } from './theia/core/theming';
import { OutputChannelManager } from './theia/output/output-channel';
import { SketchbookCommands } from './widgets/sketchbook/sketchbook-commands';

const activities = ['Code', 'Hardware', 'Test', 'Documents', 'Artifacts'] as const;
const followThemePreference = 'roboticsWorkbench.followSystemTheme';
const nativeThemePreference = 'workbench.colorTheme';
export type RoboticsActivity = (typeof activities)[number];

export function isRoboticsActivity(value: unknown): value is RoboticsActivity {
  return activities.some(activity => activity === value);
}

@injectable()
export class RoboticsShell implements FrontendApplicationContribution {
  @inject(ApplicationShell) private readonly shell: ApplicationShell;
  @inject(EditorManager) private readonly editors: EditorManager;
  @inject(CommandRegistry) private readonly commands: CommandRegistry;
  @inject(BoardsServiceProvider) private readonly boards: BoardsServiceProvider;
  @inject(OutputChannelManager) private readonly output: OutputChannelManager;
  @inject(PreferenceService) private readonly preferences: PreferenceService;
  @inject(ThemeService) private readonly themes: ThemeService;
  private readonly toDispose = new DisposableCollection();
  private readonly dark = window.matchMedia('(prefers-color-scheme: dark)');
  private readonly forced = window.matchMedia('(forced-colors: active)');

  async onDidInitializeLayout(): Promise<void> {
    await this.preferences.ready;
    if (this.followsSystemTheme) this.applyTheme();
    const refresh = () => { if (this.followsSystemTheme) this.applyTheme(); };
    for (const media of [this.dark, this.forced]) {
      media.addEventListener('change', refresh);
      this.toDispose.push({ dispose: () => media.removeEventListener('change', refresh) });
    }
    this.toDispose.push(this.preferences.onPreferenceChanged(change => {
      if (change.preferenceName === followThemePreference) this.applyTheme();
      if (change.preferenceName === nativeThemePreference && this.followsSystemTheme) {
        void this.preferences.set(followThemePreference, false, PreferenceScope.User)
          .catch(error => console.error('[Robotics Workbench theme]', error));
      }
    }));
  }

  onStop(): void {
    this.toDispose.dispose();
  }

  get followsSystemTheme(): boolean {
    return this.preferences.get<boolean>(followThemePreference) === true;
  }

  toggleSystemTheme(): Promise<void> {
    return this.preferences.set(followThemePreference, !this.followsSystemTheme, PreferenceScope.User);
  }

  private applyTheme(): void {
    if (!this.followsSystemTheme) {
      this.themes.setCurrentTheme(this.preferences.get(nativeThemePreference, this.themes.defaultTheme.id), false);
      return;
    }
    const theme = this.forced.matches
      ? (this.dark.matches ? BuiltinThemeProvider.hcTheme : BuiltinThemeProvider.hcLightTheme)
      : (this.dark.matches ? ArduinoThemes.dark : ArduinoThemes.light);
    this.themes.setCurrentTheme(theme.id, false);
  }

  get hasEditor(): boolean {
    return Boolean(this.editors.currentEditor);
  }

  get sidebarExpanded(): boolean {
    return this.shell.isExpanded('left');
  }

  async toggleSidebar(): Promise<void> {
    if (this.sidebarExpanded) {
      await this.shell.collapsePanel('left');
    } else if (!this.shell.getWidgets('left').length) {
      await this.commands.executeCommand(SketchbookCommands.TOGGLE_SKETCHBOOK_WIDGET.id);
    } else {
      this.shell.expandPanel('left');
    }
  }

  async open(activity: RoboticsActivity): Promise<void> {
    switch (activity) {
      case 'Code': {
        const editor = this.editors.currentEditor;
        if (editor) await this.shell.activateWidget(editor.id);
        break;
      }
      case 'Hardware':
        await this.boards.boardList.edit({ query: '' });
        break;
      case 'Test':
        this.output.getChannel('Arduino').show();
        break;
      case 'Artifacts':
        await this.commands.executeCommand(VerifySketch.Commands.EXPORT_BINARIES.id);
        break;
    }
  }

  get canExport(): boolean {
    return this.commands.isEnabled(VerifySketch.Commands.EXPORT_BINARIES.id);
  }
}

export function bindRoboticsShell(bind: interfaces.Bind): void {
  bind(RoboticsShell).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(RoboticsShell);
  bind(PreferenceContribution).toConstantValue({
    schema: {
      type: 'object',
      properties: {
        [followThemePreference]: {
          type: 'boolean',
          default: false,
          scope: 'application',
          description: 'Follow the system color scheme in Robotics Workbench and its native editor.',
        },
      },
    },
  });
}

const actionLabels: Partial<Record<RoboticsActivity, string>> = {
  Code: 'Focus sketch editor',
  Hardware: 'Choose board and port',
  Test: 'Open Arduino Output',
  Artifacts: 'Export compiled binary',
};

export function RoboticsShellNavigation({ shell, activity, select, hasTarget, children }: {
  shell: RoboticsShell;
  activity: RoboticsActivity;
  select: (activity: RoboticsActivity) => void;
  hasTarget: boolean;
  children?: React.ReactNode;
}): React.ReactElement {
  const tabs = React.useRef<HTMLDivElement>(null);
  const [failure, setFailure] = React.useState('');
  const [layoutPending, setLayoutPending] = React.useState(false);
  const [themePending, setThemePending] = React.useState(false);
  const unavailable = activity === 'Code' && !shell.hasEditor ? 'Open a sketch to focus its editor.' :
    activity === 'Artifacts' && !hasTarget ? 'Select a board and open a sketch to export a binary.' :
    activity === 'Artifacts' && !shell.canExport ? 'Export is currently unavailable. Check the native Sketch menu.' : '';

  function switchActivity(next: RoboticsActivity): void {
    setFailure('');
    select(next);
  }

  function navigate(event: React.KeyboardEvent<HTMLButtonElement>, index: number): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowLeft': nextIndex = (index + activities.length - 1) % activities.length; break;
      case 'ArrowRight': nextIndex = (index + 1) % activities.length; break;
      case 'Home': nextIndex = 0; break;
      case 'End': nextIndex = activities.length - 1; break;
      default: return;
    }
    event.preventDefault();
    switchActivity(activities[nextIndex]);
    tabs.current?.querySelectorAll('button')[nextIndex]?.focus();
  }

  async function openActivity(): Promise<void> {
    setFailure('');
    try {
      await shell.open(activity);
    } catch {
      setFailure(`${actionLabels[activity]} could not run. Check the native Arduino controls.`);
    }
  }

  async function toggleLayout(): Promise<void> {
    setLayoutPending(true);
    setFailure('');
    try {
      await shell.toggleSidebar();
    } catch {
      setFailure('The sidebar layout could not be changed.');
    } finally {
      setLayoutPending(false);
    }
  }

  async function toggleTheme(): Promise<void> {
    setThemePending(true);
    setFailure('');
    try {
      await shell.toggleSystemTheme();
    } catch {
      setFailure('The system theme preference could not be changed.');
    } finally {
      setThemePending(false);
    }
  }

  return (
    <div className="rw-shell">
      <div ref={tabs} className="rw-shell-tabs" role="tablist" aria-label="Workbench activities">
        {activities.map((item, index) => <button key={item} id={`rw-activity-${index}`} type="button" role="tab"
          aria-selected={item === activity} aria-controls="rw-activity-actions" tabIndex={item === activity ? 0 : -1}
          onKeyDown={event => navigate(event, index)} onClick={() => switchActivity(item)}>{item}</button>)}
      </div>
      <div className="rw-shell-action" id="rw-activity-actions" role="tabpanel"
        aria-labelledby={`rw-activity-${activities.indexOf(activity)}`} tabIndex={unavailable ? 0 : undefined}>
        {actionLabels[activity] && <button type="button" disabled={Boolean(unavailable)} onClick={() => { void openActivity(); }}>
          {actionLabels[activity]}
        </button>}
        {unavailable && <p>{unavailable}</p>}
        {children}
      </div>
      <div className="rw-shell-options">
        <button type="button" aria-disabled={layoutPending}
          onClick={() => { if (!layoutPending) void toggleLayout(); }}>
          {shell.sidebarExpanded ? 'Collapse left sidebar' : 'Expand left sidebar'}
        </button>
        <button type="button" aria-pressed={shell.followsSystemTheme} aria-disabled={themePending}
          onClick={() => { if (!themePending) void toggleTheme(); }}>Follow system theme</button>
      </div>
      {failure && <p className="rw-shell-error" role="alert">{failure}</p>}
    </div>
  );
}
