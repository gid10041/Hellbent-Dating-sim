/* 턴 중 압축 (D단계). 완료된 턴이 compressTrigger에 닿으면 앞 compressChunk턴을 오늘 요약에 합치고 원문에서 뺀다.
   백그라운드로 돌리고, 다음 AI 요청 전과 하루 마감 전에 idle()로 끝나기를 기다린다. 한 번에 하나만 돈다.
   실패하면 원문을 그대로 두고 다음 AI 대사 때 다시 시도한다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const S = G.State;

  let running = null;   // 진행 중인 압축 Promise

  // AI 대사가 뜬 직후에 부른다. 조건이 안 맞으면 아무 일도 하지 않는다.
  function trigger(id) {
    if (running) return;
    const req = G.Memory.buildCompressRequest(S.get(), id);
    if (!req) return;
    running = run(req).finally(() => { running = null; });
  }

  async function run(req) {
    let err = null;
    for (let i = 0; i < 2; i++) {
      try {
        const text = await G.Api.call(req.system, req.user, C.api.compressMaxTokens);
        const digest = G.Memory.parseDigest(text);
        S.update(d => {
          if (G.Memory.periodKey(d) !== req.period) return;   // 시간대가 바뀌었으면 적용하지 않는다
          G.Memory.applyCompress(d, req.id, digest, req.cutoff);
        });
        return;
      } catch (e) {
        err = e;
        const retryable = e.kind === 'parse' || e instanceof TypeError;
        if (!retryable || i === 1) break;
        if (e instanceof TypeError) await new Promise(r => setTimeout(r, 800));
      }
    }
    console.error('턴 중 압축 실패 (원문 유지, 다음 대사에서 다시 시도):', err);
  }

  // 진행 중인 압축이 있으면 끝날 때까지 기다린다 (없으면 바로 끝난다)
  function idle() {
    return running || Promise.resolve();
  }

  G.Compress = { trigger, idle };
})(window.Game);
