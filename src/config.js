import { fileURLToPath } from 'node:url';

export function configFile(override = process.env.LAN_MCP_CONFIG, platform = process.platform) {
  if (override) return override;
  const sample = platform === 'darwin' ? 'macos' : platform === 'win32' ? 'windows' : null;
  if (!sample) throw new Error('Set LAN_MCP_CONFIG to a configuration file on this platform.');
  return fileURLToPath(new URL('../config/' + sample + '.json', import.meta.url));
}

// The MCP SDK deliberately inherits a small environment. Preserve launcher
// settings needed by uv and npm, without forwarding the gateway's token.
export function launcherEnvironment(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([key]) =>
    /^UV_/i.test(key) || /^npm_config_prefix$/i.test(key) ||
    /^(https?_proxy|all_proxy|no_proxy|ssl_cert_file|ssl_cert_dir|node_extra_ca_certs)$/i.test(key)
  ));
}
