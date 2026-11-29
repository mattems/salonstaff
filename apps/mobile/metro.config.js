// Learn more https://docs.expo.dev/guides/customizing-metro
const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const sharedRoot = path.resolve(projectRoot, '../../packages/shared');
const sharedEntry = path.join(sharedRoot, 'src/index.ts');
// `@vericheck/react-native` is a file dependency on ~/www/vericheck (symlinked into node_modules).
const vericheckRoot = fs.realpathSync(path.resolve(projectRoot, '../../../vericheck/sdks/react-native'));

const config = getDefaultConfig(projectRoot);

// `@salonstaff/shared` and Vericheck's SDK live outside this (standalone, non-workspace) project.
config.watchFolders = [...(config.watchFolders ?? []), sharedRoot, vericheckRoot];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];

const upstreamResolve = config.resolver.resolveRequest;

/** Packages outside this project whose bare imports must come from this app's node_modules. */
const outside = [sharedRoot, vericheckRoot];

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = upstreamResolve ?? context.resolveRequest;

  if (moduleName === '@salonstaff/shared') {
    return { type: 'sourceFile', filePath: sharedEntry };
  }

  // Bare imports from those packages (`zod`, `react`, `expo-camera`…) resolve from this app's own
  // node_modules: never from the monorepo root (the web workspace's) or ~/www/vericheck's own
  // (its own React: two copies of React break hooks).
  const fromOutside = outside.some((root) => context.originModulePath.startsWith(root + path.sep));
  const isBare = !moduleName.startsWith('.') && !path.isAbsolute(moduleName);
  if (fromOutside && isBare) {
    return resolve(
      { ...context, originModulePath: path.join(projectRoot, 'package.json') },
      moduleName,
      platform,
    );
  }

  return resolve(context, moduleName, platform);
};

module.exports = config;
