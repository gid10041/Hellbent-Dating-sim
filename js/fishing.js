/* 낚시 로직 (DESIGN.md 23장). 화면을 다루지 않는 순수 함수.
   rnd: 0 이상 1 미만의 난수 함수 (테스트에서 고정할 수 있게 밖에서 넣는다). */
window.Game = window.Game || {};

(function (G) {
  // 바늘 위치 (0 = 왼쪽 끝, 1 = 오른쪽 끝). 한 번 왕복에 cycleMs.
  function needle(t, cycleMs) {
    const p = ((t % cycleMs) + cycleMs) % cycleMs / cycleMs;
    return p < 0.5 ? p * 2 : (1 - p) * 2;
  }

  // 목표 구간 만들기: 가운데 20~80% 사이에서 무작위로 놓는다. 정확 구간은 보통 구간 안쪽.
  function makeZones(rnd, perfectW, goodW) {
    const center = 0.2 + rnd() * 0.6;
    return {
      center,
      perfect: { lo: center - perfectW / 2, hi: center + perfectW / 2 },
      good: { lo: center - goodW / 2, hi: center + goodW / 2 }
    };
  }

  // 판정: 정확 구간 안이면 정확, 보통 구간 안이면 보통, 그 밖이면 놓침 (경계 포함)
  function judge(pos, zones) {
    if (pos >= zones.perfect.lo && pos <= zones.perfect.hi) return 'perfect';
    if (pos >= zones.good.lo && pos <= zones.good.hi) return 'good';
    return 'miss';
  }

  // 보상: 정확이면 물고기 1마리 (금빛 물고기 확률), 보통이면 물고기 1마리, 놓침이면 없음 (null)
  function reward(result, rnd, rareChance) {
    if (result === 'perfect') return rnd() < rareChance ? 'rare_fish' : 'fish';
    if (result === 'good') return 'fish';
    return null;
  }

  // 얻은 것 묶기: 물고기, 금빛 물고기 순서
  function summarize(list) {
    const counts = {};
    list.forEach(k => { if (k) counts[k] = (counts[k] || 0) + 1; });
    return ['fish', 'rare_fish'].filter(k => counts[k]).map(k => ({ kind: k, n: counts[k] }));
  }

  G.Fishing = { needle, makeZones, judge, reward, summarize };
})(window.Game);
