const { contextBridge, ipcRenderer: i } = require('electron');
contextBridge.exposeInMainWorld('api', {
  load: () => i.invoke('load'), alarm: t => i.send('alarm', t),
  plan: () => i.invoke('plan'), expand: b => i.invoke('expand', b),
  zoom: d => i.send('zoom', d), menu: () => i.send('menu'),
  dragStart: () => i.send('drag-start'), dragMove: (x, y) => i.send('drag-move', x, y), dragEnd: () => i.send('drag-end'),
  onFlips: cb => i.on('flips', (e, p) => cb(p))
});
