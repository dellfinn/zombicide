# C02 · câmera

Use `<CameraController width={12} depth={12}/>` dentro de um Canvas R3F ortográfico, centrado na origem, eixo Y vertical. A câmera enquadra ao montar e redimensionar. `tilt` mede a inclinação inicial em radianos a partir da vertical. O intervalo de zoom vai de 0,5 a 5 vezes o enquadramento inicial.

Arraste à esquerda ou com um dedo para deslocar. Botão direito ou dois dedos giram. Roda ou pinça aproximam. O controle bloqueia o clique após arraste superior a 5 px ou multitoque. Use onClick nas peças para selecionar.

Para comandar pelo painel, envolva o Canvas e os botões com CameraProvider. `useBoardCamera()` oferece resetCamera(), fitBoard(), focusEntity({x,z}), focusZone({x,z}), rotateBy(radianos) e zoomBy(fator). Forneça posições do mundo 3D. Nenhum comando move entidades.

Teste da raiz com `npx tsx --test apps/web/src/visual/camera/framing.test.mjs`. Em integração, validar com um plano 12 × 12, redimensionamento, toque em alvos e arraste iniciado sobre uma peça.
A cena isolada CameraExample.tsx fornece uma grade sintética, cubo e botões para testar sem o servidor.
