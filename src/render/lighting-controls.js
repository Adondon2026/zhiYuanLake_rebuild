const lightingControls={restored:true,fill:.35,ao:true,shadow:true};
const referenceLight={restored:false,fill:.99,ao:false,shadow:false};
const v11Light={restored:true,fill:.35,ao:true,shadow:true};
let bakedLighting=[];
function setLighting(settings){
 if(mirrorTarget)mirrorTarget.matrix=null;resetExposure();
 Object.assign(lightingControls,settings);
 $('skyFill').value=Math.round(lightingControls.fill*100);
 $('fillReadout').value=lightingControls.fill.toFixed(2);
 $('contactAO').checked=lightingControls.ao;
 $('localShadow').checked=lightingControls.shadow&&lightingControls.restored;
 $('localShadow').disabled=!lightingControls.restored;
 $('baselineLighting').setAttribute('aria-pressed',String(!lightingControls.restored));
 $('restoredLighting').setAttribute('aria-pressed',String(lightingControls.restored));
 if(photoLights){
   photoLights=bakedLighting[Number(lightingControls.restored)];
 }
}
$('baselineLighting').onclick=()=>setLighting(referenceLight);
$('restoredLighting').onclick=()=>setLighting(v11Light);
$('skyFill').oninput=event=>setLighting({fill:event.target.valueAsNumber/100});
$('contactAO').oninput=event=>setLighting({ao:event.target.checked});
$('localShadow').oninput=event=>setLighting({shadow:event.target.checked});
// Visibility comes from 17 static sun-depth renders. The second channel contains surface wear.
