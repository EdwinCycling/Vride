import {buildStravaIndianaBackground} from './indiana-background-model.mjs';
self.onmessage=({data})=>{
 try{self.postMessage({result:buildStravaIndianaBackground(data)});}
 catch{self.postMessage({error:true});}
};
