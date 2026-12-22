# 한국부동산원 샘플

아직 대표 샘플이 없다. 코드의 시험은 Issue #104, #110에 적힌 칸으로 만든 가짜 응답을 쓴다. 아래 명령은 소유자가 실행한다(Agent는 API를 부르지 않는다). `.env`에 `REB_API_KEY`가 있어야 한다.

```sh
cd b-go-end

# 1. 주간 정상 응답. 주 번호(WRTTIME_IDTFR_ID)와 날짜(WRTTIME_DESC)의 짝, 코드 칸이 숫자인지 문자열인지 확인한다(주 번호는 ISO 주가 아니다, Issue #110)
go run ./cmd/sample -out ../samples/repository/reb -source reb -stat T244183132827305 -item 10001 -classes 50057 -cycle WK -start 202050 -end 202649

# 2. 월간 정상 응답. 서대문구 매매
go run ./cmd/sample -out ../samples/repository/reb -source reb -stat A_2024_00016 -item 100001 -classes 530025 -cycle MM -start 202401 -end 202611

# 3. 데이터 없음(INFO-200) 응답의 모양
go run ./cmd/sample -out ../samples/repository/reb -source reb -stat T244183132827305 -item 10001 -classes 50057 -cycle WK -start 190001 -end 190003 -name error-INFO-200

# 4. 키 오류(ERROR-290) 응답의 모양. 일부러 틀린 키를 쓴다
REB_API_KEY=wrong-key go run ./cmd/sample -out ../samples/repository/reb -source reb -stat T244183132827305 -item 10001 -classes 50057 -cycle WK -start 202640 -end 202649 -name error-ERROR-290
```

- 받은 응답은 `samples/repository/reb/reb/`(git 밖)에 저장된다. 대표 샘플로 고른 것만 이 폴더로 옮긴다.
