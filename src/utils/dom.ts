/**
 * Helpers para inspección y evaluación del DOM en el contexto del navegador
 */

/**
 * Función que se ejecuta en el contexto del navegador para generar un selector CSS representativo.
 */
export function getDomSelectorScript(): string {
  return `
    function getCssSelector(el) {
      if (!(el instanceof Element)) return '';
      if (el.id) return '#' + el.id;
      
      const path = [];
      let current = el;
      while (current && current.nodeType === Node.ELEMENT_NODE && current !== document.body && current !== document.documentElement) {
        let selector = current.nodeName.toLowerCase();
        if (current.className && typeof current.className === 'string') {
          const classes = current.className.trim().split(/\\s+/).filter(c => !c.startsWith('ng-') && !c.includes(':') && c.length < 30);
          if (classes.length > 0) {
            selector += '.' + classes.slice(0, 2).join('.');
          }
        }
        
        let sibling = current;
        let nth = 1;
        while (sibling = sibling.previousElementSibling) {
          if (sibling.nodeName.toLowerCase() === current.nodeName.toLowerCase()) nth++;
        }
        if (nth > 1) {
          selector += ':nth-of-type(' + nth + ')';
        }
        
        path.unshift(selector);
        current = current.parentElement;
        if (path.length >= 4) break;
      }
      return path.join(' > ');
    }
  `;
}
