// 구글 드라이브 읽기 전용 연동 (Google Identity Services + Drive API v3)

const Drive = (() => {
  const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
  const API = 'https://www.googleapis.com/drive/v3/files';
  let token = null;
  let expires = 0;
  let client = null;
  let loading = null;

  function loadScript() {
    loading ||= new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.onload = resolve;
      s.onerror = () => {
        loading = null;
        s.remove();
        reject(new Error('구글 로그인 스크립트를 불러오지 못했습니다. 인터넷 연결을 확인하세요.'));
      };
      document.head.append(s);
    });
    return loading;
  }

  // 팝업이 차단되지 않도록 페이지를 열 때 미리 불러 둔다.
  function prepare() {
    if (CONFIG.clientId) loadScript().catch(() => {});
  }

  async function connect() {
    if (!CONFIG.clientId) throw new Error('config.js에 구글 클라이언트 ID를 먼저 넣어야 합니다. (README.md 참고)');
    if (token && Date.now() < expires) return;
    await loadScript();
    await new Promise((resolve, reject) => {
      client ||= google.accounts.oauth2.initTokenClient({
        client_id: CONFIG.clientId,
        scope: SCOPE,
        callback: () => {},
      });
      client.callback = res => {
        if (res.error) return reject(new Error('로그인 실패: ' + res.error));
        if (!google.accounts.oauth2.hasGrantedAllScopes(res, SCOPE)) {
          return reject(new Error('드라이브 읽기 권한이 허용되지 않았습니다.'));
        }
        token = res.access_token;
        expires = Date.now() + (res.expires_in - 60) * 1000;
        resolve();
      };
      client.error_callback = () => reject(new Error('로그인 창이 닫혔거나 차단되었습니다.'));
      client.requestAccessToken();
    });
  }

  async function request(url) {
    const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    if (res.status === 401) {
      token = null;
      throw new Error('로그인이 만료되었습니다. 다시 연결해 주세요.');
    }
    if (!res.ok) throw new Error(`드라이브 오류 (${res.status})`);
    return res;
  }

  async function query(q) {
    const files = [];
    let pageToken = '';
    do {
      const params = new URLSearchParams({
        q,
        fields: 'nextPageToken, files(id, name, mimeType, modifiedTime)',
        orderBy: 'name_natural',
        pageSize: '200',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const data = await (await request(`${API}?${params}`)).json();
      files.push(...data.files);
      pageToken = data.nextPageToken;
    } while (pageToken);
    return files;
  }

  async function listBooks() {
    const name = CONFIG.folderName.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const folders = await query(
      `name = '${name}' and mimeType = 'application/vnd.google-apps.folder' and 'me' in owners and trashed = false`
    );
    if (!folders.length) {
      throw new Error(`드라이브에 '${CONFIG.folderName}' 폴더가 없습니다. 폴더를 만들고 .txt 파일을 넣어 주세요.`);
    }
    const parents = folders.map(f => `'${f.id}' in parents`).join(' or ');
    const files = await query(`(${parents}) and trashed = false`);
    return files.filter(f => f.mimeType === 'text/plain' || /\.txt$/i.test(f.name));
  }

  async function download(id) {
    const res = await request(`${API}/${encodeURIComponent(id)}?alt=media`);
    return res.arrayBuffer();
  }

  return { prepare, connect, listBooks, download };
})();
