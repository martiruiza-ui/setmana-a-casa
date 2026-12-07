(() => {
  const config = window.weekCloudConfig;
  const account = document.querySelector('#account');
  const save = document.querySelector('#save');
  let client;
  let user;
  let loading = false;
  const redirectTo = new URL('.', location.href).href;
  const message = text => { exportStatus.textContent = text; };

  async function restore() {
    if (!user || !client) return;
    const owner = user.id;
    const key = dateKey(week);
    const { data, error } = await client.from('casa_weeks').select('marks')
      .eq('user_id', owner).eq('week_key', key).maybeSingle();
    if (user?.id !== owner || dateKey(week) !== key) return;
    if (error) {
      message('Ara no es pot recuperar la còpia del compte. Les marques locals continuen disponibles.');
      return;
    }
    const local = read(key, {});
    if (data && !read('draft:' + key, false) && (!Object.keys(local).length || read('saved:' + key, false))) {
      write(key, data.marks);
      write('saved:' + key, true);
      render();
    }
  }

  window.weekCloud = { restore };
  account.onclick = async () => {
    if (!client) {
      message(loading ? 'S’està carregant l’accés…' : 'L’accés amb Google encara no està disponible.');
      return;
    }
    try {
      if (user) {
        const { error } = await client.auth.signOut({scope:'local'});
        if (error) throw error;
      } else {
        const settings = await fetch(config.url + '/auth/v1/settings', {headers:{apikey:config.key}});
        if (!settings.ok) throw new Error('No es pot consultar Google.');
        if (!(await settings.json()).external?.google) {
          message('Cal activar Google al projecte de Supabase per poder entrar.');
          return;
        }
        const { error } = await client.auth.signInWithOAuth({
          provider:'google', options:{redirectTo, queryParams:{prompt:'select_account'}}
        });
        if (error) throw error;
      }
    } catch {
      message('No s’ha pogut completar l’accés amb Google.');
    }
  };

  save.onclick = async () => {
    if (!user || !client) { account.click(); return; }
    const key = dateKey(week);
    const marks = read(key, {});
    const owner = user.id;
    save.disabled = true;
    try {
      const { error } = await client.from('casa_weeks')
        .upsert({user_id:owner, week_key:key, marks}, {onConflict:'user_id,week_key'});
      if (error) throw error;
      if (user?.id !== owner) return;
      write('saved:' + key, true);
      if (JSON.stringify(read(key, {})) === JSON.stringify(marks)) {
        write('draft:' + key, false);
        message('Setmana desada al teu compte.');
      } else {
        message('Còpia desada. Hi ha canvis nous pendents de desar.');
      }
    } catch {
      message('No s’ha pogut desar al compte. Les marques continuen en aquesta tauleta.');
    } finally {
      save.disabled = false;
    }
  };

  if (!config) return;
  loading = true;
  import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm').then(({createClient}) => {
    client = createClient(config.url, config.key, {
      auth:{flowType:'pkce', storageKey:'setmana-a-casa-auth'}
    });
    client.auth.onAuthStateChange((_event, session) => {
      const previous = user?.id;
      user = session?.user ?? null;
      account.textContent = user ? 'Surt del compte' : 'Entra amb Google';
      if (user && user.id !== previous) setTimeout(restore, 0);
    });
  }).catch(() => message('No s’ha pogut carregar l’accés amb Google.'))
    .finally(() => { loading = false; });
})();
