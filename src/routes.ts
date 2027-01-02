const workspace = ['#workspace', '#signup', '#integrations', '#settings', '#accounts', '#files']
/** Addresses inside the workspace, which ask visitors to sign in. Every other one is the front page. */
export const inWorkspace = (hash: string) => workspace.includes(hash)
/** Visitors get the landing page here. Invites, shared pages and password resets go to the app. */
export const isLanding = (hash: string, search = '') =>
  !inWorkspace(hash) && !/^#(join|read)=/.test(hash) && !new URLSearchParams(search).has('token')
