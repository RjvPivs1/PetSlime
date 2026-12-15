const tls = require('node:tls');
tls.setDefaultCACertificates([
  ...tls.getCACertificates('bundled'),
  ...tls.getCACertificates('system')
]);

const { build, Platform } = require('electron-builder');
const { Arch } = require('builder-util');
const config = {
  ...require('../package.json').build,
  directories: { output: 'dist-fixed' },
  electronDist: 'node_modules/electron/dist'
};

build({
  targets: Platform.WINDOWS.createTarget(['portable'], Arch.x64),
  config
}).then((artifacts) => {
  console.log(JSON.stringify({ artifacts }));
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
