# Conferir a caneta digital

Os testes automatizados simulam eventos de caneta e toque no Chromium. Eles cobrem o contorno com pressão, a reabertura do quadro, a rejeição de palma, a ponta apagadora e o retorno à navegação após cancelar ou perder o foco. O resultado automatizado não confirma o que um driver físico informa ao WebView.

Para conferir um dispositivo, registre modelo, sistema, versão do navegador ou WebView e os valores observados de `pointerType`, `pressure`, `button` e `buttons`. No editor em modo de desenvolvimento, o console pode observar os eventos sem mudar o quadro.

```js
const probe = new AbortController();
const board = document.querySelector('[data-testid="canvas"]');
for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) {
  board.addEventListener(type, event => console.log(type, {
    pointerType: event.pointerType,
    pressure: event.pressure,
    button: event.button,
    buttons: event.buttons,
    coalesced: event.getCoalescedEvents?.().length,
  }), { signal: probe.signal });
}
// Para terminar, execute probe.abort().
```

1. Escreva com pressão crescente e compare com um traço de mouse. Salve e reabra o .wbs e confira se o contorno da caneta permaneceu igual.
2. Desmarque **Desenhar com o dedo**, comece um traço, apoie a palma e continue escrevendo. A câmera deve ficar parada e só o traço da caneta deve aparecer. Levante a caneta e os dedos, depois confira se dois novos contatos voltaram a fazer pinça.
3. Vire a caneta sobre um traço descartável. Confira a exclusão e retome a escrita com a ponta. Um único **Desfazer** deve reverter a passagem da borracha. Teste também a troca de foco no meio de um gesto.

O padrão indica a ponta apagadora com `button = 5` ou com o bit `32` em `buttons`. O botão lateral usa outro bit. Se o driver não expuser a ponta apagadora, use a borracha na barra. [Padrão Pointer Events](https://www.w3.org/TR/pointerevents/#button-states)
