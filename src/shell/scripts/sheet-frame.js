function sheetBackButton(back) {
  return back ? '<button type="button" class="sheet-back" data-sheet-back>← 戻る</button>' : '';
}

function bindSheetDismiss(surface, outside, dismiss) {
  let pressedOutside = false;
  surface.onpointerdown = event => {
    pressedOutside = event.isPrimary && event.button === 0 && outside(event);
  };
  surface.onpointercancel = () => { pressedOutside = false; };
  surface.onclick = event => {
    const shouldDismiss = pressedOutside && outside(event);
    pressedOutside = false;
    if (shouldDismiss) dismiss();
  };
}

function sheetDialogOutside(dialog, event) {
  if (event.target !== dialog) return false;
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
}
