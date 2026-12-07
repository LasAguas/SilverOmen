// Footer component
// Usage: Footer.render(targetSelector, basePath)
// basePath adjusts asset paths per page depth (e.g. '' for root, '../' for /pages/)

var Footer = (function () {
  var socialLinks = [
    { name: 'Spotify', img: 'Spotify Logo.png', href: 'https://open.spotify.com/artist/04PVbCwPl3UEsNnVJUZbUl' },
    { name: 'Apple Music', img: 'Apple Music Logo.png', href: 'https://music.apple.com/gb/artist/silver-omen/1820988833' },
    { name: 'YouTube', img: 'YouTube Logo.png', href: 'https://www.youtube.com/@silveromen.mp4' },
    { name: 'Instagram', img: 'Instagram Logo.png', href: 'instagram.com/silver.omen' },
    { name: 'Facebook', img: 'Facebook Logo.png', href: 'https://www.facebook.com/silveromenmusic' },
    { name: 'Bandcamp', img: 'Bandcamp Logo.png', href: 'https://silveromen.bandcamp.com/track/welcome-to-the-club' },
    { name: 'Tidal', img: 'Tidal Logo.png', href: 'https://tidal.com/track/528763304/u' },
    { name: 'Deezer', img: 'Deezer Logo.png', href: 'https://www.deezer.com/en/artist/319371991' }
  ];

  var contactLinks = [
    { label: 'Press', email: 'jc@lovebymistake.co' },
    { label: 'General Inquiries', email: 'hi@silveromen.com' }
  ];

  function buildContacts() {
    return contactLinks.map(function (c) {
      return (
        '<a href="mailto:' + c.email + '" class="footer-contact">' +
          '<span class="footer-contact-label">' + c.label + '</span>' +
          '<span class="footer-contact-email">' + c.email + '</span>' +
        '</a>'
      );
    }).join('');
  }

  function buildSocialIcons(base) {
    return socialLinks.map(function (s) {
      return (
        '<a href="' + s.href + '" class="footer-social-link" aria-label="' + s.name + '">' +
          '<img src="' + base + 'assets/images/Socials Logos/' + s.img + '" alt="' + s.name + '" />' +
        '</a>'
      );
    }).join('');
  }

  function render(targetSelector, basePath) {
    var base = basePath || '';
    var html =
      '<footer class="footer">' +
        '<div class="footer-inner">' +
          '<div class="footer-socials">' +
            buildSocialIcons(base) +
          '</div>' +
          '<div class="footer-contacts">' +
            buildContacts() +
          '</div>' +
          '<div class="footer-bottom">' +
            '<span class="footer-copy">&copy; ' + new Date().getFullYear() + ' Silver Omen. All rights reserved. &nbsp;&middot;&nbsp; <a href="' + base + 'privacy" style="text-decoration:underline">Privacy Policy</a> &nbsp;&middot;&nbsp; <button type="button" data-cookie-settings style="background:none;border:0;padding:0;font:inherit;letter-spacing:inherit;color:inherit;text-decoration:underline;cursor:pointer">Cookie settings</button></span>' +
          '</div>' +
        '</div>' +
      '</footer>';

    var target = document.querySelector(targetSelector);
    if (target) {
      target.insertAdjacentHTML('beforeend', html);
    }
  }

  return { render: render };
})();
