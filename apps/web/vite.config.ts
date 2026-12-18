import {defineConfig,type Plugin} from 'vite'
import {readdirSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import react from '@vitejs/plugin-react'
const localFacesDirectory=fileURLToPath(new URL('../../references/map/local-official/',import.meta.url))
const localFacesRoute='/__local-map-faces'
const faceFile=/^[1-9][RV]\.webp$/

function isLoopbackHost(host:string|boolean|undefined){
  return !host||host==='localhost'||host==='127.0.0.1'||host==='::1'
}

function listFaces(){
  try{
    return readdirSync(localFacesDirectory,{withFileTypes:true})
      .filter(f=>f.isFile()&&faceFile.test(f.name))
      .map(f=>f.name.slice(0,-5))
      .sort()
  }catch{return []}
}

function localMapFaces():Plugin{
  return {
    name:'vigilia-local-map-faces',
    apply:'serve',
    config(config,{isPreview}){
      if(!isPreview&&isLoopbackHost(config.server?.host)){
        return {define:{__VIGILIA_LOCAL_TILE_IDS__:JSON.stringify(listFaces())}}
      }
    },
    configureServer(server){
      if(!isLoopbackHost(server.config.server.host))return
      const faces=listFaces()
      server.middlewares.use(async(req,res,next)=>{
        const path=req.url?.split('?')[0]
        if(req.method!=='GET'||!path||!(path===localFacesRoute||path.startsWith(localFacesRoute+'/')))return next()
        res.setHeader('Cache-Control','no-store')
        if(path===localFacesRoute){
          res.setHeader('Content-Type','application/json')
          return res.end(JSON.stringify(faces))
        }
        const file=path.slice(localFacesRoute.length+1)
        if(faceFile.test(file)&&faces.includes(file.slice(0,-5))){
          const bytes=await readFile(join(localFacesDirectory,file)).catch(()=>undefined)
          if(bytes){
            res.setHeader('Content-Type','image/webp')
            return res.end(bytes)
          }
        }
        res.statusCode=404
        return res.end()
      })
    },
  }
}

export default defineConfig({
  plugins:[react(),localMapFaces()],
  server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/references/map/local-official/**']},proxy:{'/socket.io':{target:'http://localhost:3001',ws:true}}}
})
