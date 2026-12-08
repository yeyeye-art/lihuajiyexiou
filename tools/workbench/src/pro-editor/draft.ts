import type { EmbroideryProject } from './embroidery/types';
let opened: Promise<IDBDatabase> | undefined;
function database() {
  if (!opened)
    opened = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('lihuaji-professional-editor', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('drafts');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch((err) => {
      opened = undefined;
      throw err;
    });
  return opened;
}
export async function draft(): Promise<EmbroideryProject | undefined> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const req = db.transaction('drafts').objectStore('drafts').get('latest');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function save(p: EmbroideryProject) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('drafts', 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.objectStore('drafts').put(p, 'latest');
  });
}
