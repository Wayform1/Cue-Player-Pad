'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  pickAudioFile: (title) => ipcRenderer.invoke('dialog:pick-audio', title),
  readAudioFile: (filePath) => ipcRenderer.invoke('fs:read-audio', filePath),
  loadConfig: () => ipcRenderer.invoke('config:load'),
  saveConfig: (data) => ipcRenderer.invoke('config:save', data),
  saveConfigSync: (data) => ipcRenderer.sendSync('config:save-sync', data),
  getConfigPath: () => ipcRenderer.invoke('config:path'),
  saveProject: (data) => ipcRenderer.invoke('project:save', data),
  openProject: (options) => ipcRenderer.invoke('project:open', options),
  publishRemoteState: (state) => ipcRenderer.send('remote:publish', state),
  getRemoteInfo: () => ipcRenderer.invoke('remote:info'),
  discoverRemoteHosts: () => ipcRenderer.invoke('remote:discover'),
  onRemoteCommand: (callback) => {
    const listener = (_event, command) => callback(command);
    ipcRenderer.on('remote:command', listener);
    return () => ipcRenderer.removeListener('remote:command', listener);
  },
  onRemoteProject: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('remote:project-open', listener);
    return () => ipcRenderer.removeListener('remote:project-open', listener);
  },
  completeRemoteProject: (payload) => ipcRenderer.send('remote:project-applied', payload),
  getUpdaterState: () => ipcRenderer.invoke('updater:state'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  openReleasesPage: () => ipcRenderer.invoke('updater:open-releases'),
  onUpdaterState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('updater:state', listener);
    return () => ipcRenderer.removeListener('updater:state', listener);
  },
});
