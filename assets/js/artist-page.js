// Artist Pages: content edited in the Las Aguas dashboard, shown on this site.
// Usage: ArtistPage.mount('#artist-page', 'slug')
// A new page is a copy of prty.html with a different slug.
// Everything from the API is added as text nodes and attributes, never as HTML.

var ArtistPage = (function () {
  var API_BASE = 'https://lasaguasproductions.com'; // dashboard origin
  var SITE_NAME = 'Silver Omen';
  var TIMEOUT_MS = 12000;

  // Resolves to the page data, or null when there is nothing published.
  // Rejects on anything temporary, so the visitor can retry.
  function getArtistPage(slug) {
    var controller = window.AbortController ? new AbortController() : null;
    var timer = controller && setTimeout(function () { controller.abort(); }, TIMEOUT_MS);

    return fetch(API_BASE + '/api/pages-public/resolve?slug=' + encodeURIComponent(slug),
        controller ? { signal: controller.signal } : {})
      .then(function (res) {
        if (res.status === 404 || res.status === 400) return null;
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json().then(function (data) {
          if (!data || !data.page || !Array.isArray(data.blocks)) throw new Error('Unexpected response');
          return data;
        });
      })
      .finally(function () { if (timer) clearTimeout(timer); });
  }

  // POSTs JSON to the dashboard. Resolves to { ok, status, error } for any answer
  // the server gives; rejects only when the request itself fails or times out.
  function postJson(path, body) {
    var controller = window.AbortController ? new AbortController() : null;
    var timer = controller && setTimeout(function () { controller.abort(); }, TIMEOUT_MS);

    return fetch(API_BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller ? controller.signal : undefined
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          return {
            ok: res.ok && !!data && data.ok === true,
            status: res.status,
            error: data && typeof data.error === 'string' ? data.error : ''
          };
        });
      })
      .finally(function () { if (timer) clearTimeout(timer); });
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function isHttps(url) {
    return typeof url === 'string' && url.indexOf('https://') === 0;
  }

  // Adds one line of text to a node, turning bare https:// URLs into links.
  function appendLine(parent, line) {
    line.split(/(https:\/\/[^\s<>"]+)/).forEach(function (part, i) {
      if (i % 2 === 0) {
        if (part) parent.appendChild(document.createTextNode(part));
        return;
      }
      // Punctuation that ends the sentence is not part of the address
      var url = part.replace(/[.,;:!?'’”]+$/, '');
      while (url.slice(-1) === ')' && url.split('(').length < url.split(')').length) {
        url = url.slice(0, -1);
      }
      var link = el('a', '', url);
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
      parent.appendChild(link);
      if (part.length > url.length) parent.appendChild(document.createTextNode(part.slice(url.length)));
    });
  }

  // One renderer per block type. Types not listed here are skipped.
  var renderers = {
    text: function (block) {
      if (typeof block.body !== 'string') return null;
      var wrap = el('div', 'ap-text');
      block.body.replace(/\r\n?/g, '\n').split(/\n\s*\n/).forEach(function (paragraph) {
        if (!paragraph.trim()) return;
        var p = el('p');
        paragraph.split('\n').forEach(function (line, i) {
          if (i) p.appendChild(el('br'));
          appendLine(p, line);
        });
        wrap.appendChild(p);
      });
      return wrap;
    },

    image: function (block, context) {
      if (!isHttps(block.url)) return null;
      var figure = el('figure', 'ap-image is-loading');
      var img = el('img');
      var first = context.images++ === 0;
      img.alt = block.caption || context.title;
      img.loading = first ? 'eager' : 'lazy';
      if (first) img.setAttribute('fetchpriority', 'high');
      img.onload = img.onerror = function () { figure.classList.remove('is-loading'); };
      img.src = block.url;
      figure.appendChild(img);
      if (block.caption) figure.appendChild(el('figcaption', '', block.caption));
      return figure;
    },

    audio: function (block, context) {
      if (!isHttps(block.url)) return null;
      var wrap = el('div', 'ap-audio');
      if (block.title) wrap.appendChild(el('p', 'ap-audio-title', block.title));
      var audio = el('audio');
      audio.controls = true;
      audio.preload = 'none';
      audio.src = block.url;
      var label = block.title || context.title;
      if (label) audio.setAttribute('aria-label', label);
      wrap.appendChild(audio);
      return wrap;
    },

    // A text box visitors can send a message through. Only ever posts to the
    // Las Aguas submit endpoint; the message is emailed to the artist.
    form: function (block, context) {
      var id = 'ap-form-' + block.id;
      var form = el('form', 'ap-form');

      if (block.prompt) {
        var label = el('label', 'ap-form-label', block.prompt);
        label.htmlFor = id;
        form.appendChild(label);
      }

      var textarea = el('textarea', 'ap-form-input');
      textarea.id = id;
      textarea.name = 'message';
      textarea.rows = 5;
      textarea.maxLength = 3000;
      textarea.required = true;
      if (!block.prompt) {
        textarea.setAttribute('aria-label', 'Your message');
        textarea.placeholder = 'Write your message';
      }
      form.appendChild(textarea);

      var email = null;
      if (block.ask_email === true) {
        email = el('input', 'ap-form-input');
        email.type = 'email';
        email.name = 'email';
        email.maxLength = 254;
        email.autocomplete = 'email';
        email.placeholder = 'Your email, if you want a reply';
        email.setAttribute('aria-label', 'Your email (optional)');
        form.appendChild(email);
      }

      // Honeypot: hidden from people, bots tend to fill it in
      var trap = el('div', 'ap-form-hp');
      trap.setAttribute('aria-hidden', 'true');
      var hp = el('input');
      hp.type = 'text';
      hp.name = 'hp';
      hp.tabIndex = -1;
      hp.autocomplete = 'off';
      trap.appendChild(hp);
      form.appendChild(trap);

      var buttonText = block.button || 'Send';
      var button = el('button', 'ap-form-button', buttonText);
      button.type = 'submit';
      button.disabled = true; // until something is typed
      form.appendChild(button);

      var status = el('p', 'ap-form-status');
      status.setAttribute('role', 'status');
      form.appendChild(status);

      var sending = false;
      function refresh() {
        button.disabled = sending || !textarea.value.trim();
      }
      textarea.addEventListener('input', refresh);

      function showError(text) {
        status.textContent = text;
      }

      function showThanks() {
        var thanks = el('p', 'ap-message ap-form-thanks', 'Thanks, sent!');
        thanks.setAttribute('role', 'status');
        thanks.tabIndex = -1;
        form.replaceWith(thanks);
        thanks.focus();
      }

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var message = textarea.value.trim();
        if (sending || !message) return;

        sending = true;
        button.textContent = 'Sending…';
        form.setAttribute('aria-busy', 'true');
        status.textContent = '';
        refresh();

        var payload = { slug: context.slug, blockId: block.id, message: message, hp: hp.value };
        if (email && email.value.trim()) payload.email = email.value.trim();

        postJson('/api/pages-public/submit', payload)
          .then(function (result) {
            if (result.ok) return showThanks();
            if (result.status === 404) showError('This form isn’t available anymore.');
            else showError(result.error || 'Couldn’t send, please try again.');
          })
          .catch(function () { showError('Couldn’t send, please try again.'); })
          .then(function () {
            // On failure the form is still on the page: let them retry, keep what they typed
            if (!form.isConnected) return;
            sending = false;
            button.textContent = buttonText;
            form.removeAttribute('aria-busy');
            refresh();
          });
      });

      return form;
    }
  };

  function message(text) {
    return el('p', 'ap-message', text);
  }

  function render(container, data, slug) {
    // The title is optional: empty means no heading at all (not the artist name)
    var heading = data.page.title || '';
    var context = { title: heading, images: 0, slug: slug };
    var blocks = el('div', 'ap-blocks');

    data.blocks.forEach(function (block) {
      if (!block || !Object.prototype.hasOwnProperty.call(renderers, block.type)) return;
      var node = renderers[block.type](block, context);
      if (!node) return;
      node.setAttribute('data-block-id', block.id);
      blocks.appendChild(node);
    });

    container.textContent = '';
    if (heading) container.appendChild(el('h1', 'ap-title', heading));
    container.appendChild(blocks.children.length ? blocks : message('Nothing here yet, check back soon.'));

    // The artist's name is only used for the browser tab when there is no title
    var tabTitle = heading || data.artistName || SITE_NAME;
    document.title = tabTitle === SITE_NAME ? tabTitle : tabTitle + ' | ' + SITE_NAME;
  }

  function renderSkeleton(container) {
    container.textContent = '';
    var skeleton = el('div', 'ap-skeleton');
    skeleton.setAttribute('role', 'status');
    skeleton.setAttribute('aria-label', 'Loading');
    skeleton.appendChild(el('div', 'ap-skeleton-title'));
    skeleton.appendChild(el('div', 'ap-skeleton-block'));
    container.appendChild(skeleton);
  }

  function renderEmpty(container) {
    container.textContent = '';
    container.appendChild(message('Nothing here yet, check back soon.'));
  }

  function renderError(container, retry) {
    container.textContent = '';
    container.appendChild(message('Couldn’t load, try again.'));
    var button = el('button', 'ap-retry', 'Try again');
    button.type = 'button';
    button.addEventListener('click', retry);
    container.appendChild(button);
  }

  function mount(targetSelector, slug) {
    var container = document.querySelector(targetSelector);
    if (!container) return;

    // Starting one player pauses the others ("play" does not bubble, so capture)
    if (!container.dataset.apMounted) {
      container.dataset.apMounted = 'true';
      container.addEventListener('play', function (e) {
        container.querySelectorAll('audio').forEach(function (other) {
          if (other !== e.target) other.pause();
        });
      }, true);
    }

    function load() {
      renderSkeleton(container);
      getArtistPage(slug)
        .then(function (data) {
          if (data) render(container, data, slug);
          else renderEmpty(container);
        })
        .catch(function () { renderError(container, load); });
    }

    load();
  }

  return { mount: mount };
})();
