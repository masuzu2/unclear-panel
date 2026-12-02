// unclear panel — ExtendScript host (Premiere Pro side)
//
// SIGNATURE CONTRACT — must match js/cs-mock.js exactly (see its header):
//   unc.getHost()          -> "premiere"
//   unc.getSequenceInfo()  -> {ok, name, fps, projectPath, error?}
//   unc.exportSequence(outPath, eprPath) -> {ok, error?}
//   unc.importFile(path)   -> {ok, error?}
//   unc.revealFolder(path) -> {ok}
//
// NOTE (tested status): this file cannot be exercised without a running
// Premiere Pro. It follows the documented ExtendScript API; when Premiere is
// available, run the end-to-end checklist in README.md before trusting it.

var unc = (function () {
    function fail(msg) {
        return JSON.stringify({ ok: false, error: msg });
    }

    function getSequenceInfo() {
        try {
            var seq = app.project.activeSequence;
            if (!seq) {
                return fail("no active sequence");
            }
            var projectPath = app.project.path;
            if (!projectPath || projectPath === "") {
                projectPath = ""; // unsaved project — export still works
            }
            // frameRateHorizontal is fps×100 in Premiere (2997 = 29.97 fps, 2500 = 25 fps)
            // — normalize to real fps here so the panel contract is "plain fps".
            var fps = Math.round((parseInt(seq.frameRateHorizontal, 10) || 0) / 100);
            if (!fps || fps < 1) fps = 60; // paranoia: never hand blur a 0 fps
            return JSON.stringify({
                ok: true,
                name: seq.name,
                fps: fps,
                projectPath: projectPath
            });
        } catch (e) {
            return fail(String(e));
        }
    }

    // eprPath "" -> try to find a ProRes 422 preset in the Premiere install dir
    function findEpr() {
        try {
            var presetsRoot = app.path + "/MediaIO System Presets";
            var f = new Folder(presetsRoot);
            if (!f.exists) return "";
            var all = [];
            function walk(dir) {
                var items = dir.getFiles();
                for (var i = 0; i < items.length; i++) {
                    if (items[i] instanceof Folder) walk(items[i]);
                    else if (items[i].fullName.toLowerCase().indexOf(".epr") !== -1) all.push(items[i].fullName);
                }
            }
            walk(f);
            for (var i = 0; i < all.length; i++) {
                if (all[i].toLowerCase().indexOf("prores 422") !== -1) return all[i];
            }
            return all.length ? all[0] : "";
        } catch (e) {
            return "";
        }
    }

    function exportSequence(outPath, eprPath) {
        try {
            var seq = app.project.activeSequence;
            if (!seq) return fail("no active sequence");
            var preset = eprPath && eprPath !== "" ? eprPath : findEpr();
            if (!preset) {
                return fail("no .epr export preset found — set one in settings (gear icon)");
            }
            // Documented signature: exportAsMediaDirect(outputPath, presetPath, workAreaType)
            // workAreaType is an integer (0 = entire sequence); PProPanel sample uses
            // app.encoder.ENCODE_ENTIRE. There is no "app.encoders" object.
            var workAreaType = 0;
            try {
                if (app.encoder && app.encoder.ENCODE_ENTIRE !== undefined) {
                    workAreaType = app.encoder.ENCODE_ENTIRE;
                }
            } catch (encErr) { /* fall back to 0 */ }
            var ok = seq.exportAsMediaDirect(outPath, preset, workAreaType);
            return JSON.stringify({ ok: !!ok });
        } catch (e) {
            return fail(String(e));
        }
    }

    function importFile(path) {
        try {
            var bin = app.project.rootItem;
            var ok = app.project.importFiles([path], true, bin, false);
            return JSON.stringify({ ok: !!ok });
        } catch (e) {
            return fail(String(e));
        }
    }

    function revealFolder(path) {
        try {
            system.callSystem('explorer /select,"' + path + '"');
            return JSON.stringify({ ok: true });
        } catch (e) {
            return fail(String(e));
        }
    }

    return {
        getHost: function () { return "premiere"; },
        getSequenceInfo: getSequenceInfo,
        exportSequence: exportSequence,
        importFile: importFile,
        revealFolder: revealFolder
    };
})();

// evalScript("unc") stringifies? No — evalScript returns the value of the last
// expression. Panel code calls e.g. "unc.getSequenceInfo()" directly.
"unc loaded";
