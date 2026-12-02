const path = require('path');

// babel-preset-expo, "expo" paketinin kendi bağımlılığıdır. npm onu bazen proje köküne değil
// node_modules/expo/node_modules içine koyar; o zaman 'babel-preset-expo' adı kökten bulunamaz
// ("Cannot find module 'babel-preset-expo'"). Ön ayarı expo'nun durduğu yerden çözüyoruz:
// iki yerleşimde de yüklü expo sürümüyle eşleşen ön ayar kullanılır.
function expoPreset() {
  try {
    const expoDir = path.dirname(require.resolve('expo/package.json'));
    return require.resolve('babel-preset-expo', { paths: [expoDir] });
  } catch {
    return 'babel-preset-expo';
  }
}

module.exports = function (api) {
  api.cache(true);
  return {
    presets: [expoPreset()],
  };
};
