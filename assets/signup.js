/* Mel Robbins 中文站 - reader signup -> Supabase REST (anon key + RLS) */
(function () {
  'use strict';

  var CFG = window.MR_SIGNUP_CFG || {};
  var URL = CFG.url || '';
  var KEY = CFG.anonKey || '';
  var TABLE = CFG.table || 'mr_signups';

  function isZh() {
    var lang = document.documentElement.lang || '';
    return lang.indexOf('zh') === 0 || window.localStorage.getItem('mr_lang') === 'zh';
  }
  function t(en, zh) { return isZh() ? zh : en; }

  function validEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  }

  function status(el, msg, ok) {
    if (!el) return;
    el.textContent = msg;
    el.style.color = ok ? '#1a7f37' : '#b42318';
    el.style.marginTop = '8px';
    el.style.fontSize = '13px';
    el.style.minHeight = '1.2em';
  }

  function submit(form) {
    var nameEl = form.querySelector('[data-mr-name]');
    var emailEl = form.querySelector('[data-mr-email]');
    var msgEl = form.querySelector('[data-mr-msg]');
    var btn = form.querySelector('button[type="submit"]');

    var first_name = nameEl ? nameEl.value.trim() : '';
    var email = emailEl ? emailEl.value.trim() : '';

    if (!validEmail(email)) {
      status(msgEl, t('Please enter a valid email address.', '请输入有效的电子邮箱地址。'), false);
      (emailEl && emailEl.focus) && emailEl.focus();
      return;
    }

    if (!URL || !KEY) {
      status(msgEl, t('Signup is not configured yet.', '订阅功能尚未配置。'), false);
      return;
    }

    if (btn) { btn.disabled = true; btn.dataset.mrBusy = '1'; }
    status(msgEl, t('Submitting…', '提交中…'), true);

    var payload = {
      email: email,
      source: form.getAttribute('data-source') || 'unknown',
      lang: isZh() ? 'zh' : 'en',
      page_url: window.location.href
    };
    if (first_name) payload.first_name = first_name;

    // NOTE: do NOT send "resolution=ignore-duplicates" — it triggers
    // ON CONFLICT DO NOTHING, which needs SELECT on the conflicting row and
    // fails with an RLS error because anon has no SELECT policy. Plain insert
    // works; a duplicate email returns 409 which we treat as success.
    fetch(URL.replace(/\/$/, '') + '/rest/v1/' + TABLE, {
      method: 'POST',
      headers: {
        'apikey': KEY,
        'Authorization': 'Bearer ' + KEY,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (res.ok || res.status === 201 || res.status === 204) {
        status(msgEl, t('Thanks for signing up!', '订阅成功，感谢你的登记！'), true);
        form.reset();
      } else if (res.status === 409) {
        // duplicate (email + source) — already registered, treat as success
        status(msgEl, t('You are already signed up. Thank you!', '你已登记过，感谢关注！'), true);
        form.reset();
      } else {
        return res.text().then(function (txt) {
          var detail = '';
          try { var j = JSON.parse(txt); detail = j.message || j.hint || ''; } catch (e) {}
          status(msgEl, t('Signup failed. Please try again.', '订阅失败，请稍后重试。') + (detail ? ' (' + detail + ')' : ''), false);
        });
      }
    }).catch(function () {
      status(msgEl, t('Network error. Please try again.', '网络错误，请稍后重试。'), false);
    }).then(function () {
      if (btn) { btn.disabled = false; delete btn.dataset.mrBusy; }
    });
  }

  function bind() {
    var forms = document.querySelectorAll('form[data-mr-signup]');
    for (var i = 0; i < forms.length; i++) {
      (function (f) {
        if (f.dataset.mrBound) return;
        f.dataset.mrBound = '1';
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          e.stopPropagation();
          submit(f);
        });
      })(forms[i]);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
  // dynamic forms (popups injected later)
  if (window.MutationObserver) {
    var mo = new MutationObserver(function () { bind(); });
    mo.observe(document.body, { childList: true, subtree: true });
  }
})();
