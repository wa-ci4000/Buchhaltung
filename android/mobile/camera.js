'use strict';
const receiptCamera = (() => {
  const booking = document.querySelector('#dlg');
  const camera = document.querySelector('#receiptCamera');
  const video = camera.querySelector('video');
  const shutter = camera.querySelector('#takeReceipt');
  const error = document.querySelector('#d_err');
  const list = document.querySelector('#receiptPhotos');
  const photos = [];
  let session = 0;

  function stop() {
    session++;
    video.srcObject?.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    shutter.disabled = true;
    if (camera.open) camera.close();
  }

  function renderPhotos() {
    list.replaceChildren();
    for (const file of photos) {
      const row = document.createElement('div');
      row.className = 'fl';
      const label = document.createElement('span');
      label.textContent = file.name;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn';
      remove.textContent = 'Entfernen';
      remove.onclick = () => { photos.splice(photos.indexOf(file), 1); renderPhotos(); };
      row.append(label, remove);
      list.append(row);
    }
  }

  async function open() {
    if (!booking.open || document.querySelector('#app').hidden) return;
    error.textContent = '';
    const current = ++session;
    shutter.disabled = true;
    camera.showModal();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: {facingMode: {ideal:'environment'}, width:{ideal:2560}, height:{ideal:1920}}
      });
      if (current !== session) { stream.getTracks().forEach(track => track.stop()); return; }
      video.srcObject = stream;
      await video.play();
      if (current === session) shutter.disabled = false;
    } catch (e) {
      if (current !== session) return;
      stop();
      error.textContent = e.name === 'NotAllowedError' ? 'Kamerazugriff abgelehnt. Du kannst ihn in den Android-App-Einstellungen erlauben.' :
        'Kamera nicht verfügbar. Du kannst weiterhin eine Datei anhängen.';
    }
  }

  shutter.onclick = async () => {
    if (!video.videoWidth || !video.videoHeight) return;
    const current = session;
    shutter.disabled = true;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (current !== session) return;
      if (!blob || blob.size > 25e6-100) throw Error('Foto konnte nicht übernommen werden.');
      const stamp = new Date().toISOString().replace(/[:.]/g,'-');
      photos.push(new File([blob], 'Nachweis-'+stamp+'.jpg', {type:'image/jpeg'}));
      renderPhotos();
      receiptReader.scan(photos[photos.length-1]);
    } catch (e) { error.textContent=e.message; }
    finally { if (current === session) stop(); }
  };

  function reset() { stop(); photos.length=0; renderPhotos(); }
  document.querySelector('#openReceiptCamera').onclick = open;
  camera.querySelector('#cancelReceipt').onclick = stop;
  camera.oncancel = e => { e.preventDefault(); stop(); };
  booking.addEventListener('close', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  return {photos,stop,reset};
})();
