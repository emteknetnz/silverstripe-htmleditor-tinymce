export const createInitConfig = (rawConfig, target) => {
  const { selector, external_plugins: externalPlugins = {}, ...rest } = rawConfig;
  const plugins = Object.fromEntries(
    Object.entries(externalPlugins).filter(([name]) => !name.startsWith('ss'))
  );
  return { ...rest, external_plugins: plugins, target };
};

const normalise = (html) => String(html || '').replace(/>\s+</g, '><').trim();

export const isSameContent = (first, second) => normalise(first) === normalise(second);
