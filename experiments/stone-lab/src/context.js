const $=id=>document.getElementById(id),canvas=$('c'),gl=canvas.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});
function fail(e){$('err').style.display='block';$('err').textContent='无法运行 WebGL2：'+e;throw Error(e)}if(!gl)fail('请在支持 WebGL2 的浏览器打开。');
