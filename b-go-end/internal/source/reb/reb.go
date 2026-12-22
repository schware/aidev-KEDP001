// Package reb는 한국부동산원 R-ONE SttsApiTblData 제공처다(KEDP001-D027).
package reb

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"time"

	"github.com/schware/aidev-KEDP001/b-go-end/internal/fetch"
	"github.com/schware/aidev-KEDP001/b-go-end/internal/source"
)

const (
	baseURL = "https://www.reb.or.kr/r-one/openapi/SttsApiTblData.do"
	// 한 페이지의 행 수(pSize 최댓값). 전체 행 수가 넘으면 나누어 받는다(KEDP001-D022 21).
	pageSize = 1000

	okCode     = "INFO-000"
	noDataCode = "INFO-200"
)

// Source는 한국부동산원 제공처다.
type Source struct{ source.Base }

var (
	_ source.Source      = (*Source)(nil)
	_ source.FullRefetch = (*Source)(nil)
)

// New는 한국부동산원 제공처를 만든다. client는 key를 가리도록 만든 것이어야 한다.
func New(key string, client *fetch.Client) *Source {
	return &Source{source.NewBase("reb", "REB_API_KEY", key, client)}
}

// FullRefetch는 수집할 때마다 차트 기간 전체를 다시 받는다는 표시다(KEDP001-D027 결론 4).
// 지수의 기준 시점이 바뀌면 과거 값이 모두 바뀐다. 마지막 값부터만 받으면 옛 기준과 새 기준이 섞인다.
func (s *Source) FullRefetch() {}

// Fetch는 SttsApiTblData 원본 응답(JSON)을 돌려준다.
func (s *Source) Fetch(ctx context.Context, req source.Request) ([]byte, error) {
	// 지역이나 항목이 빠지면 여러 계열이 섞여 온다.
	if req.Indicator.ItemCode == "" || len(req.Indicator.Classes) != 1 {
		return nil, errors.New("reb: want ITM_ID (item_code) and one CLS_ID (classes)")
	}
	return s.Get(ctx, func(key string) string { return dataURL(key, req) })
}

// dataURL은 키가 들어간 요청 주소를 만든다. 이 주소는 fetch.Client를 거쳐서만 기록한다.
func dataURL(key string, req source.Request) string {
	ind := req.Indicator
	q := url.Values{}
	q.Set("Key", key)
	q.Set("Type", "json")
	q.Set("pIndex", strconv.Itoa(req.PageNumber()))
	q.Set("pSize", strconv.Itoa(pageSize))
	q.Set("STATBL_ID", ind.StatCode)
	q.Set("DTACYCLE_CD", cycleCode(ind.Cycle))
	q.Set("CLS_ID", ind.Classes[0])
	q.Set("ITM_ID", ind.ItemCode)
	q.Set("START_WRTTIME", req.Start)
	q.Set("END_WRTTIME", req.End)
	return baseURL + "?" + q.Encode()
}

// cycleCode는 주기를 요청 값(DTACYCLE_CD)으로 바꾼다. W는 WK, M은 MM이다. 그 밖(cmd/sample이 넣은 WK, MM)은 그대로다.
func cycleCode(cycle string) string {
	switch cycle {
	case "W":
		return "WK"
	case "M":
		return "MM"
	}
	return cycle
}

// Period는 t가 들어 있는 기간을 요청 형식으로 돌려준다.
// W 202649(ISO 연도와 주 번호), M 202611. 다른 주기는 쓰지 않는다.
// 부동산원의 주 번호는 ISO와 한 주 어긋날 수 있다. 그래서 W는 Widen으로 넓힌 범위로만 쓴다.
func (s *Source) Period(cycle string, t time.Time) (string, error) {
	switch cycle {
	case "W":
		year, week := t.ISOWeek()
		return fmt.Sprintf("%04d%02d", year, week), nil
	case "M":
		return t.Format("200601"), nil
	}
	return "", source.UnsupportedCycle(s.Name(), cycle)
}

// Widen은 W의 수집 범위를 앞뒤로 2주씩 넓힌다(Issue #110).
//
// 부동산원 번호는 해마다 ISO와 같거나 한 주 빠르다(2021, 2022년: 202201 = 2021-12-27).
// 오늘의 ISO 번호까지만 받으면 어긋난 해에는 가장 최근 주가 빠진다. 없는 번호까지 요청해도 있는 행만 온다.
func (s *Source) Widen(cycle string, from, to time.Time) (time.Time, time.Time) {
	if cycle != "W" {
		return from, to
	}
	return from.AddDate(0, 0, -14), to.AddDate(0, 0, 14)
}

type result struct {
	Code    string `json:"CODE"`
	Message string `json:"MESSAGE"`
}

type response struct {
	// 배열의 첫째에 head, 둘째에 row가 있다.
	Data []struct {
		Head []struct {
			ListTotalCount int     `json:"list_total_count"`
			Result         *result `json:"RESULT"`
		} `json:"head"`
	} `json:"SttsApiTblData"`
	// 오류나 데이터 없음이면 RESULT만 온다.
	Result *result `json:"RESULT"`
}

// LastPage는 head의 list_total_count로 마지막 페이지 번호를 돌려준다. 읽을 수 없으면 1이다.
func (s *Source) LastPage(body []byte) int {
	var r response
	if json.Unmarshal(body, &r) != nil {
		return 1
	}
	for _, d := range r.Data {
		for _, h := range d.Head {
			if h.ListTotalCount > 0 {
				return source.Pages(h.ListTotalCount, pageSize)
			}
		}
	}
	return 1
}

// Check는 응답에 적힌 제공처 결과를 확인한다. 오류나 데이터 없음이면 *source.APIError다(예: ERROR-290 인증키 오류).
func Check(body []byte) error {
	var r response
	if err := json.Unmarshal(body, &r); err != nil {
		return fmt.Errorf("reb: parse response: %w", err)
	}
	results := []*result{r.Result}
	for _, d := range r.Data {
		for _, h := range d.Head {
			results = append(results, h.Result)
		}
	}
	for _, res := range results {
		if res != nil && res.Code != okCode {
			return &source.APIError{Source: "reb", Code: res.Code, Message: res.Message, NoData: res.Code == noDataCode}
		}
	}
	if r.Data == nil {
		return errors.New("reb: response has neither SttsApiTblData nor RESULT")
	}
	return nil
}
