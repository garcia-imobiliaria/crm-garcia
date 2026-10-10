const limites=new Map();
function componentes(lista=[]){const p=(t,curto=false)=>lista.find(c=>c.types?.includes(t))?.[curto?'shortText':'longText']||'';return {logradouro:p('route'),numero:p('street_number'),bairro:p('sublocality_level_1')||p('sublocality'),cidade:p('administrative_area_level_2')||p('locality'),estado:p('administrative_area_level_1',true),cep:p('postal_code')};}
async function buscar(req,res){
 const {texto,placeId,sessao}=req.body||{};if(typeof sessao!=='string'||!/^[a-zA-Z0-9_-]{10,80}$/.test(sessao)||placeId!==undefined&&(typeof placeId!=='string'||!/^[a-zA-Z0-9_-]{5,200}$/.test(placeId))||!placeId&&(typeof texto!=='string'||texto.trim().length<4||texto.length>300))return res.status(400).json({sucesso:false,mensagem:'Busca de endereço inválida.'});
 const agora=Date.now();for(const [id,v] of limites)if(v.ate<agora)limites.delete(id);const v=limites.get(req.usuario.id)||{n:0,ate:agora+60000};if(++v.n>60)return res.status(429).json({sucesso:false,mensagem:'Aguarde antes de buscar outro endereço.'});limites.set(req.usuario.id,v);
 const chave=process.env.GOOGLE_PLACES_API_KEY||process.env.GOOGLE_GEOCODING_API_KEY;if(!chave)return res.status(503).json({sucesso:false,mensagem:'Configure a Places API (New) para ativar as sugestões de endereço.'});
 try{const url=placeId?'https://places.googleapis.com/v1/places/'+encodeURIComponent(placeId)+'?languageCode=pt-BR&sessionToken='+encodeURIComponent(sessao):'https://places.googleapis.com/v1/places:autocomplete';
 const r=await fetch(url,{method:placeId?'GET':'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':chave,'X-Goog-FieldMask':placeId?'addressComponents,formattedAddress':'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text'},...(!placeId?{body:JSON.stringify({input:texto.trim(),includedRegionCodes:['br'],languageCode:'pt-BR',sessionToken:sessao})}:{}),signal:AbortSignal.timeout(8000)});
 if(!r.ok)return res.status(502).json({sucesso:false,mensagem:r.status===403?'Habilite a Places API (New) e permita seu uso na chave do servidor para ativar sugestões.':'Sugestões indisponíveis. Você pode preencher o endereço manualmente.'});
 const j=await r.json();return res.json({sucesso:true,dados:placeId?{endereco:componentes(j.addressComponents)}:(j.suggestions||[]).filter(x=>x.placePrediction).map(x=>({id:x.placePrediction.placeId,texto:x.placePrediction.text.text}))});
 }catch{return res.status(502).json({sucesso:false,mensagem:'Não foi possível consultar as sugestões. Preencha manualmente ou tente novamente.'});}
}
module.exports={buscar,componentes};

