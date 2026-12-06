'use strict';

const { app } = require('electron');
const { mkdirSync } = require('node:fs');
const { isAbsolute, join } = require('node:path');

const profile = process.env.RWB_PACKAGED_PROFILE ?? join(app.getPath('appData'), 'Robotics Workbench');
if (!isAbsolute(profile)) throw new Error('The Robotics Workbench profile must be an absolute path.');
const roaming = join(profile, 'AppData', 'Roaming');
const local = join(profile, 'AppData', 'Local');
const electron = join(profile, 'electron');
for (const directory of [roaming, local, electron]) mkdirSync(directory, { recursive: true });
app.setPath('userData', electron);
process.env.USERPROFILE = profile;
process.env.APPDATA = roaming;
process.env.LOCALAPPDATA = local;
process.env.THEIA_DEFAULT_PLUGINS = 'local-dir:' + join(__dirname, 'plugins');
process.env.RWB_SPIKE_ENABLED ??= '1';
process.env.RWB_SPIKE_NODE = join(__dirname, 'workbench', 'node.exe');
process.env.RWB_SPIKE_CLIENT = join(__dirname, 'workbench', 'companion-client.cjs');
process.env.RWB_SPIKE_COMPANION = join(__dirname, 'workbench', 'companion.js');
process.env.RWB_STANDALONE_MANUAL_UPDATES = '1';

require('./lib/backend/electron-main');
