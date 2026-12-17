function render() {
  // Header + loader
  Header.render('#root', '');

  // Footer
  Footer.render('#root', '');

  // Init header behaviors (loader, scroll)
  Header.init();

  // Wire the newsletter form to the Las Aguas dashboard mailing list
  SilverOmenMailingSignup({
    form: 'mc-embedded-subscribe-form',
    slug: 'newsletter-sign-up-htuw',
    formId: 'd7a4d029-6735-418c-878c-861f4cc53c06',
    msg: 'mc-signup-msg',
    consent: 'mc-consent-home',
  });
}

render();
