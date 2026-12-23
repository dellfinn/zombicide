# Animações para Three.js

Cada GLB deste diretório contém apenas os movimentos e a hierarquia de referência. Carregue a malha da pasta de origem e aplique os clipes pelo nome dos ossos. Por exemplo, use herois/silas.glb com animacoes/silas.glb. O mesmo vale para inimigos e variantes.

| Alvo | Clipes |
| --- | --- |
| 6 heróis | repouso, andar, correr, atacar, dano, morrer, abrir, magia |
| 4 inimigos (lerdo, balofo, abominacao, necromante) | repouso, andar, correr, atacar, dano, morrer |
| Necromante | também magia |
| porta.glb e cripta.glb | abrir, fechar |

Use porta.glb com qualquer porta fechada e cripta.glb com qualquer entrada de cripta fechada. Os eixos de giro ficam nos próprios modelos. O gesto abrir de um herói e o movimento da porta são independentes.

~~~js
import { AnimationMixer, LoopOnce } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const loader = new GLTFLoader()
const [modelo, banco] = await Promise.all([
  loader.loadAsync('/previews/herois/silas.glb'),
  loader.loadAsync('/previews/animacoes/silas.glb')
])
const mixer = new AnimationMixer(modelo.scene)
function tocar(nome) {
  const action = mixer.clipAction(banco.animations.find(clip => clip.name === nome))
  if (!['repouso', 'andar', 'correr'].includes(nome)) {
    action.setLoop(LoopOnce, 1)
    action.clampWhenFinished = true
  }
  mixer.stopAllAction()
  action.reset().play()
}
tocar('andar')
// Adicione modelo.scene à cena e chame mixer.update(deltaEmSegundos) a cada quadro.
~~~

Os caminhos do exemplo pressupõem que o servidor exponha previews na raiz. Os ciclos ocorrem no lugar. O jogo controla o deslocamento, o equipamento e os efeitos visuais. As animações são uma primeira versão procedural. Não há simulação de roupa ou colisões, e pode haver interseções, especialmente na queda. Testes em Three.js fora da partida.

![Amostras dos movimentos](catalogo.jpg)
