const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bubsy', {
  isApp: true,
  store: {
    load: () => ipcRenderer.sendSync('store:load'),
    save: (obj) => ipcRenderer.invoke('store:save', obj),
  },
  writing: {
    list: () => ipcRenderer.invoke('writing:list'),
    read: (date) => ipcRenderer.invoke('writing:read', date),
    write: (date, text) => ipcRenderer.invoke('writing:write', date, text),
    open: (date) => ipcRenderer.invoke('writing:open', date),
    burn: (date) => ipcRenderer.invoke('writing:burn', date),
    access: () => ipcRenderer.invoke('writing:access'),
    fixAccess: () => ipcRenderer.invoke('writing:fixAccess'),
  },
  update: {
    check: () => ipcRenderer.invoke('update:check'),
    install: (manifest) => ipcRenderer.invoke('update:install', manifest),
    onProgress: (cb) => ipcRenderer.on('update:progress', (e, p) => cb(p)),
  },
  // big extras (the tarot decks) that live outside the app's own content, so updates never fetch them again
  packs: {
    status: (name) => ipcRenderer.invoke('packs:status', name),
    get: (name) => ipcRenderer.invoke('packs:get', name),
    onProgress: (cb) => ipcRenderer.on('packs:progress', (e, name, p) => cb(name, p)),
  },
  // where her things are saved, and the backup
  library: {
    info: () => ipcRenderer.invoke('library:info'),
    pick: () => ipcRenderer.invoke('library:pick'),
    move: () => ipcRenderer.invoke('library:move'),
    adopt: () => ipcRenderer.invoke('library:adopt'),
    backupPick: () => ipcRenderer.invoke('library:backupPick'),
    backupNow: () => ipcRenderer.invoke('library:backupNow'),
    backupOff: () => ipcRenderer.invoke('library:backupOff'),
    show: (which) => ipcRenderer.invoke('library:show', which),
    onProgress: (cb) => { const f = (e, p) => cb(p); ipcRenderer.on('library:progress', f); return () => ipcRenderer.removeListener('library:progress', f); },
    onBackup: (cb) => ipcRenderer.on('library:backup', (e, info) => cb(info)),
  },
  // a picture (PNG bytes): the Mac's share menu, the clipboard, or her Downloads folder
  share: {
    menu: (bytes, name) => ipcRenderer.invoke('share:menu', bytes, name),
    copy: (bytes) => ipcRenderer.invoke('share:copy', bytes),
    save: (bytes, name) => ipcRenderer.invoke('share:save', bytes, name),
  },
  info: () => ipcRenderer.invoke('app:info'),
  touchbar: {
    show: (items) => ipcRenderer.send('touchbar', items),
    onTouch: (cb) => ipcRenderer.on('touchbar:click', (e, id, value) => cb(id, value)),
  },
});
