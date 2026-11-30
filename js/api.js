/* AI 호출. 설정(prefs)의 모델과 키를 읽어 Claude 직접 호출 또는 GPT-6 Luna 중계 호출을 한다.
   호출 방식은 관찰 페이지(index.html)와 같다. */
window.Game = window.Game || {};

(function (G) {
  const C = G.CONFIG;
  const P = G.Prefs;

  function apiError(message) {
    const e = new Error(message);
    e.kind = 'api';
    return e;
  }

  async function callClaude(system, user, maxTokens) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': P.get('apiKey'),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: C.api.claudeModel,
        max_tokens: maxTokens,
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: user }]
      })
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.content) {
      throw apiError('Claude 오류 - ' + ((d.error && d.error.message) || ('HTTP ' + r.status)));
    }
    return d.content.map(i => i.text || '').join('');
  }

  // OpenAI Responses API 응답에서 글자만 꺼낸다
  function extractOpenAIText(data) {
    if (typeof data.output_text === 'string') return data.output_text;
    const parts = [];
    (data.output || []).forEach(item => {
      if (item.type !== 'message') return;
      (item.content || []).forEach(c => {
        if (c.type === 'output_text' && c.text) parts.push(c.text);
      });
    });
    return parts.join('');
  }

  async function callLuna(system, user, maxTokens) {
    const url = P.get('apiBaseUrl');
    if (!url) throw apiError('GPT-6 Luna는 중계기 주소가 필요합니다. 설정에서 입력하세요.');
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: P.get('apiKey'), stable: system, dynamic: user, maxTokens })
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      throw apiError('Luna 오류 - ' + ((d.error && d.error.message) || ('HTTP ' + r.status)));
    }
    const text = extractOpenAIText(d);
    if (!text) throw apiError('모델 응답이 비어 있습니다.');
    return text;
  }

  // system: 고정 부분 (캐시 대상), user: 변동 부분
  function call(system, user, maxTokens) {
    if (!P.get('apiKey')) {
      return Promise.reject(apiError('API 키가 없습니다. 설정에서 입력하세요.'));
    }
    return P.get('model') === 'luna'
      ? callLuna(system, user, maxTokens)
      : callClaude(system, user, maxTokens);
  }

  G.Api = { call };
})(window.Game);
