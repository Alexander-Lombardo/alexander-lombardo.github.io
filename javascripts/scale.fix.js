// Minimal theme - viewport scaling fix for mobile devices
(function(document) {
  var metas = document.getElementsByTagName('meta'),
      changeViewportContent = function(content) {
        for (var i = 0; i < metas.length; i++) {
          if (metas[i].name === 'viewport') {
            metas[i].content = content;
          }
        }
      },
      initialize = function() {
        changeViewportContent('width=device-width, initial-scale=1');
      };

  if (navigator.userAgent.match(/iPhone/i)) {
    initialize();

    window.addEventListener('orientationchange', function() {
      changeViewportContent('width=device-width, initial-scale=1, maximum-scale=1');
      setTimeout(function() {
        changeViewportContent('width=device-width, initial-scale=1');
      }, 500);
    }, false);
  }
})(document);
