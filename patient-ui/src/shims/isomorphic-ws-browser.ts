const WS: typeof WebSocket =
  typeof WebSocket !== 'undefined' ? WebSocket : (undefined as unknown as typeof WebSocket);

export { WS as WebSocket };

export default WS;


