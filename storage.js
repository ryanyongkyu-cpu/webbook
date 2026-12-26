// 이 기기에 저장한 책(IndexedDB)

const Offline = (() => {
  let dbPromise;

  function open() {
    dbPromise ||= new Promise((resolve, reject) => {
      const req = indexedDB.open('webbook', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('books', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function run(mode, action) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('books', mode);
      const req = action(tx.objectStore('books'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  return {
    list: () => run('readonly', s => s.getAll()),
    get: id => run('readonly', s => s.get(id)),
    save: book => run('readwrite', s => s.put(book)),
    remove: id => run('readwrite', s => s.delete(id)),
  };
})();
