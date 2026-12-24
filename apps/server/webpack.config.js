/**
 * Общий пакет собираем вместе с сервером, а не подключаем как внешний: тогда
 * `nest start --watch` видит правки карт и баланса и перезапускает сервер сам.
 */
module.exports = (options) => {
  const [isExternal] = options.externals;
  return {
    ...options,
    externals: [
      (data, callback) =>
        data.request === '@game/shared'
          ? callback()
          : isExternal(data, callback),
    ],
  };
};
