'use strict';
const fs = require('fs'), path = require('path');
const within = (root, file) => {
  const relative = path.relative(root, file);
  return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
};

// Opt-in project layout. Standalone converter output retains its original layout.
function resourceLayout(root) {
  root = path.resolve(root);
  const project = path.dirname(path.dirname(root));
  const config = path.join(project, 'cocos-studio-resource-layout.json');
  if (!fs.existsSync(config)) return null;
  const value = JSON.parse(fs.readFileSync(config, 'utf8'));
  if (value.schemaVersion !== 1) throw Error('Unsupported Studio resource layout');
  const assets = path.join(project, 'assets');
  const roots = [value.studioRoot, value.assetRoot].map(relative => {
    if (typeof relative !== 'string' || path.isAbsolute(relative)) throw Error('Invalid Studio layout root');
    const resolved = path.resolve(project, relative);
    if (resolved === assets || !within(assets, resolved)) throw Error('Studio layout must stay inside project assets');
    return resolved;
  });
  if (!roots.includes(root)) return null;
  const [studioRoot, assetRoot] = roots;
  const originalAsset = parts => {
    if (parts[0]?.toLowerCase() === 'ui' || parts[0]?.toLowerCase() === 'ui.meta')
      throw Error('Studio UI must use imported SpriteFrames');
    return path.join(assetRoot, ...parts);
  };
  return { roots, studioRoot, assetRoot, resolve(relative) {
    const requested = path.resolve(root, relative);
    if (!roots.some(base => within(base, requested))) throw Error('输出资源路径越界');
    const studioRelative = path.relative(studioRoot, requested).replace(/\\/g, '/');
    if (within(studioRoot, requested)) {
      const parts = studioRelative.split('/'), index = parts.indexOf('asset');
      if (index >= 0) return originalAsset(parts.slice(index + 1));
      for (const [prefix, target] of Object.entries(value.sidecars || {})) {
        if (studioRelative.startsWith(prefix)) return path.join(assetRoot, target, studioRelative.slice(prefix.length));
      }
    }
    // The role packager now writes directly into assetRoot using the same Assets API.
    if (within(assetRoot, requested)) {
      const parts = path.relative(assetRoot, requested).split(path.sep), index = parts.indexOf('asset');
      return originalAsset(parts.slice(index + 1));
    }
    return requested;
  } };
}
module.exports = { resourceLayout };
