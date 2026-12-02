// unclear panel — browser mock for CEP/JSX APIs (Task 3)
//
// SIGNATURE CONTRACT — must match jsx/host.jsx exactly. If you change a
// signature there, change it here (and vice versa):
//   unc.getHost()          -> "premiere" (in CEP) | "browser" (mock)
//   unc.getSequenceInfo()  -> {ok, name, fps, projectPath, error?}
//   unc.exportSequence(outPath, eprPath) -> Promise<{ok, error?}>   (resolves after fake delay in mock)
//   unc.importFile(path)   -> Promise<{ok, error?}>
//   unc.revealFolder(path) -> {ok}
//
// VALUE contract: getSequenceInfo().fps is PLAIN fps (60, not 6000). host.jsx
// normalizes Premiere's frameRateHorizontal (fps×100) before answering.
//
// In CEP, real CSInterface.evalScript talks to host.jsx. In a plain browser
// there is no __adobe_cep__, so everything below is faked for development
// and Playwright tests.
(function () {
  'use strict';

  var IN_CEP = typeof window.__adobe_cep__ !== 'undefined';

  function evalScriptAsync(code) {
    return new Promise(function (resolve) {
      var cs = new window.CSInterface();
      cs.evalScript(code, function (res) {
        resolve(res);
      });
    });
  }

  function parseJsonish(raw) {
    // host.jsx returns JSON.stringify'ed results; evalScript gives "EvalScript error."
    // when something threw.
    if (!raw || raw === 'EvalScript error.') return { ok: false, error: raw || 'EvalScript error.' };
    try { return JSON.parse(raw); } catch (e) { return { ok: false, error: String(raw) }; }
  }

  var unc;

  if (IN_CEP) {
    unc = {
      host: 'premiere',
      getHost: function () { return 'premiere'; },
      getSequenceInfo: function () {
        return evalScriptAsync('unc.getSequenceInfo()').then(parseJsonish);
      },
      exportSequence: function (outPath, eprPath) {
        var call = 'unc.exportSequence(' + JSON.stringify(outPath) + ',' + JSON.stringify(eprPath || '') + ')';
        return evalScriptAsync(call).then(parseJsonish);
      },
      importFile: function (path) {
        return evalScriptAsync('unc.importFile(' + JSON.stringify(path) + ')').then(parseJsonish);
      },
      revealFolder: function (path) {
        return evalScriptAsync('unc.revealFolder(' + JSON.stringify(path) + ')').then(parseJsonish);
      }
    };
  } else {
    // ---- browser mock ----
    var MOCK_SEQ = {
      ok: true,
      name: 'my-amazing-seq',
      fps: 60,
      projectPath: 'C:\\fake\\projects\\my project.prproj'
    };

    function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

    unc = {
      host: 'browser',
      getHost: function () { return 'browser'; },
      getSequenceInfo: function () { return Promise.resolve(MOCK_SEQ); },
      exportSequence: function (outPath) {
        // fake an export: 1s pause, then report success. Tests that need a real
        // file should use engine integration (test/test-engine.js) instead.
        return delay(1000).then(function () { return { ok: true }; });
      },
      importFile: function (path) {
        console.log('[mock] importFile:', path);
        return Promise.resolve({ ok: true });
      },
      revealFolder: function (path) {
        console.log('[mock] revealFolder:', path);
        return Promise.resolve({ ok: true });
      }
    };
  }

  window.unc = unc;
})();
