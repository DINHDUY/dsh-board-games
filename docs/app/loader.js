// window.__ModuleLoader__ — the DSH-style module loader contract the plugin
// client bundles self-register through:
//
//   window.__ModuleLoader__.load({ id, factory(require) })
//
// Classic (non-module) script: loaded before the plugin bundles so the
// loader exists when they execute. Collected modules are drained by
// app/main.js once React and the Cordis runtime are ready.
(function () {
  var pending = [];
  var drained = false;
  var drainCb = null;

  window.__ModuleLoader__ = {
    load: function (entry) {
      if (drained) drainCb && drainCb(entry);
      else pending.push(entry);
    },
    /** Called by the host runtime; resolves with every module (early + later). */
    drain: function () {
      drained = true;
      var all = pending.slice();
      pending = [];
      drainCb = function (entry) {
        all.push(entry);
      };
      return all;
    },
  };
})();