export function gain(out: AudioNode, value = 0) {
  const node = out.context.createGain()
  node.gain.value = value
  node.connect(out)
  return node
}

export function filter(out: AudioNode, type: BiquadFilterType, cutoff: number) {
  const node = out.context.createBiquadFilter()
  node.type = type
  node.Q.value = -1
  node.frequency.value = cutoff
  node.connect(out)
  return node
}

export function pan(out: AudioNode, value: number) {
  const node = out.context.createStereoPanner()
  node.pan.value = value
  node.connect(out)
  return node
}

export function smooth(param: AudioParam, value: number, t: number, response = 0.05) {
  param.setTargetAtTime(value, t, response)
}
