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
      audio.setAttribute('aria-label', block.title || context.title);
      wrap.appendChild(audio);
      return wrap;
    }
  };

  function message(text) {
    return el('p', 'ap-message', text);
  }

  function render(container, data) {
    var title = data.page.title || data.artistName || SITE_NAME;
    var context = { title: title, images: 0 };
    var blocks = el('div', 'ap-blocks');

    data.blocks.forEach(function (block) {
      if (!block || !Object.prototype.hasOwnProperty.call(renderers, block.type)) return;
      var node = renderers[block.type](block, context);
      if (!node) return;
      node.setAttribute('data-block-id', block.id);
      blocks.appendChild(node);
    });

    container.textContent = '';
    container.appendChild(el('h1', 'ap-title', title));
    container.appendChild(blocks.children.length ? blocks : message('Nothing here yet, check back soon.'));
    document.title = title === SITE_NAME ? title : title + ' | ' + SITE_NAME;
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
          if (data) render(container, data);
          else renderEmpty(container);
        })
        .catch(function () { renderError(container, load); });
    }

    load();
  }

  return { mount: mount };
})();
