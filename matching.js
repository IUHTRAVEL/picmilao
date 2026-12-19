/* PicMilao local image-similarity engine.
   Perceptual hash (16x16 colour structure grid) + colour histogram.
   Runs entirely in the browser. No face recognition, no identification. */
(function (global) {
  'use strict';
  var GRID = 16;          // 16x16 structure grid
  var BINS = 4;           // 4x4x4 colour histogram

  /* data: RGBA pixel array (Uint8ClampedArray or plain array), w/h in pixels.
     Returns a small feature object that can be compared with similarity(). */
  function featuresFromPixels(data, w, h) {
    var gray = new Array(GRID * GRID * 3).fill(0); // RGB structure grid
    var counts = new Array(GRID * GRID).fill(0);
    var hist = new Array(BINS * BINS * BINS).fill(0);
    var rSum = 0, gSum = 0, bSum = 0, n = 0;
    // Sample at most ~200x200 points for speed on large photos.
    var stepX = Math.max(1, Math.floor(w / 200));
    var stepY = Math.max(1, Math.floor(h / 200));
    for (var y = 0; y < h; y += stepY) {
      var gy = Math.min(GRID - 1, Math.floor(y / h * GRID));
      for (var x = 0; x < w; x += stepX) {
        var i = (y * w + x) * 4;
        var r = data[i], g = data[i + 1], b = data[i + 2];
        var gx = Math.min(GRID - 1, Math.floor(x / w * GRID));
        var cell = gy * GRID + gx;
        gray[cell * 3] += r; gray[cell * 3 + 1] += g; gray[cell * 3 + 2] += b;
        counts[cell]++;
        var rb = Math.min(BINS - 1, Math.floor(r / 64));
        var gb = Math.min(BINS - 1, Math.floor(g / 64));
        var bb = Math.min(BINS - 1, Math.floor(b / 64));
        hist[(rb * BINS + gb) * BINS + bb]++;
        rSum += r; gSum += g; bSum += b; n++;
      }
    }
    for (var c = 0; c < GRID * GRID; c++) {
      var cnt = counts[c] || 1;
      gray[c * 3] /= cnt; gray[c * 3 + 1] /= cnt; gray[c * 3 + 2] /= cnt;
    }
    for (var k = 0; k < hist.length; k++) hist[k] = n ? hist[k] / n : 0;
    return {
      gray: gray,
      hist: hist,
      avg: n ? [rSum / n, gSum / n, bSum / n] : [0, 0, 0]
    };
  }

  /* Similarity 0..100. Structure matters most, then colour. */
  function similarity(a, b) {
    var diff = 0;
    for (var i = 0; i < a.gray.length; i++) diff += Math.abs(a.gray[i] - b.gray[i]);
    var structScore = 1 - (diff / a.gray.length) / 255;          // 0..1
    var histInter = 0;
    for (var j = 0; j < a.hist.length; j++) histInter += Math.min(a.hist[j], b.hist[j]);
    var avgDist = Math.sqrt(
      Math.pow(a.avg[0] - b.avg[0], 2) +
      Math.pow(a.avg[1] - b.avg[1], 2) +
      Math.pow(a.avg[2] - b.avg[2], 2)) / (255 * Math.sqrt(3));
    var colourScore = 0.7 * histInter + 0.3 * (1 - avgDist);
    var score = 0.6 * structScore + 0.4 * colourScore;
    return Math.max(0, Math.min(100, Math.round(score * 100)));
  }

  /* Best score against 1-2 reference photos. */
  function bestSimilarity(refs, candidate) {
    var best = 0;
    for (var i = 0; i < refs.length; i++) {
      var s = similarity(refs[i], candidate);
      if (s > best) best = s;
    }
    return best;
  }

  var api = { featuresFromPixels: featuresFromPixels, similarity: similarity, bestSimilarity: bestSimilarity };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PicMilaoMatch = api;
})(typeof window !== 'undefined' ? window : globalThis);
