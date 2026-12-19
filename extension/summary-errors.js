export function summaryError(code,httpStatus){
  if(code==='public_daily_limit')return '오늘의 분석 요청 한도에 도달했습니다. 나중에 다시 시도해 주세요.';
  if(code==='summary_review_invalid')return 'AI 근거 검토의 응답 형식이 맞지 않아 요약을 표시하지 않았습니다.';
  if(code==='summary_review_incomplete')return 'AI 근거 검토에서 일부 항목의 확인 결과가 누락되거나 항목 ID가 맞지 않습니다.';
  const known={summary_not_configured:'서버의 OPENAI_API_KEY 설정이 필요합니다.',summary_auth_failed:'서버의 OpenAI API 인증을 확인해 주세요.',summary_model_unavailable:'OPENAI_MODEL의 모델 접근 권한을 확인해 주세요.',summary_quota_exceeded:'OpenAI API 잔액 또는 프로젝트 예산·사용 한도를 확인해 주세요.',summary_rate_limited:'OpenAI 요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.',summary_busy:'로컬 서버에서 다른 정리 작업을 처리하고 있습니다. 잠시 후 다시 시도해 주세요.',summary_timeout:'정보 정리 시간이 초과됐습니다.',summary_review_failed:'정리 결과의 근거 검토를 완료하지 못했습니다.',summary_invalid_response:'OpenAI 정리 응답이 올바르지 않아 표시하지 않았습니다.',summary_connection_failed:'로컬 서버가 OpenAI에 연결하지 못했습니다.',invalid_summary_request:'정리 요청 형식이 맞지 않습니다. 서버와 확장을 모두 새로고침해 주세요.',invalid_summary_evidence:'정리할 원문이 중복되거나 처리 범위를 벗어났습니다. 다시 분석해 주세요.'};
  if(known[code])return known[code];
  if(httpStatus===401||httpStatus===403)return '로컬 서버 호출 인증이 필요합니다. 분석 서버의 호출 인증 설정을 관리자에게 확인해 주세요.';
  if(httpStatus===404)return '서버에 요약 기능이 없습니다. server에서 실행 중인 서버를 종료하고 다시 시작해 주세요.';
  if(httpStatus===413)return '정리할 안내의 양이 서버 요청 상한을 초과했습니다.';
  if(httpStatus===429)return '로컬 서버의 요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.';
  return '서버 연결 또는 정리 응답을 확인해 주세요.';
}
export function summaryFailureMessage(error){
  if(error?.name==='TimeoutError'||error?.name==='AbortError')return '정보 정리 시간이 초과되거나 요청이 중단됐습니다.';
  if(error instanceof TypeError)return '분석 서버에 연결하지 못했습니다. 서버 자동 실행 설정을 확인해 주세요.';
  if(error instanceof SyntaxError)return '로컬 서버 응답을 읽지 못했습니다. 서버와 확장을 모두 새로고침해 주세요.';
  return error instanceof Error?error.message.slice(0,400):'서버 연결을 확인해 주세요.';
}
