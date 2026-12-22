package reb

import (
	"errors"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/schware/aidev-KEDP001/b-go-end/internal/config"
	"github.com/schware/aidev-KEDP001/b-go-end/internal/fetch"
	"github.com/schware/aidev-KEDP001/b-go-end/internal/source"
)

// 실제 응답 샘플을 받기 전이라 응답 본문은 Issue #104에 적힌 모양으로 만든 가짜다.

func weekly() source.Request {
	return source.Request{
		Indicator: config.Indicator{Source: "reb", StatCode: "T244183132827305", ItemCode: "10001", Classes: []string{"50057"}, Cycle: "W"},
		Start:     "202152", End: "202652", Page: 2,
	}
}

func TestDataURL(t *testing.T) {
	// 키의 특수 글자는 인코딩된다.
	u, err := url.Parse(dataURL("fake+/=key", weekly()))
	if err != nil {
		t.Fatal(err)
	}
	if got := u.Scheme + "://" + u.Host + u.Path; got != baseURL {
		t.Errorf("url = %s", got)
	}
	want := map[string]string{
		"Key": "fake+/=key", "Type": "json", "pIndex": "2", "pSize": "1000", "STATBL_ID": "T244183132827305",
		"DTACYCLE_CD": "WK", "CLS_ID": "50057", "ITM_ID": "10001", "START_WRTTIME": "202152", "END_WRTTIME": "202652",
	}
	q := u.Query()
	if len(q) != len(want) {
		t.Errorf("query has %d values, want %d", len(q), len(want))
	}
	for k, v := range want {
		if q.Get(k) != v {
			t.Errorf("%s = %q, want %q", k, q.Get(k), v)
		}
	}
	for cycle, code := range map[string]string{"M": "MM", "MM": "MM", "WK": "WK"} {
		req := weekly()
		req.Indicator.Cycle = cycle
		if got := dataURL("k", req); !strings.Contains(got, "DTACYCLE_CD="+code+"&") {
			t.Errorf("cycle %s: %s", cycle, got)
		}
	}
	// 기록에 쓰는 주소에는 키가 없다.
	if m := fetch.Mask(dataURL("fake+/=key", weekly()), "fake+/=key"); !strings.Contains(m, "Key=***&") {
		t.Errorf("masked = %s", m)
	}
}

func TestPeriod(t *testing.T) {
	s := New("", nil)
	day := func(v string) time.Time {
		d, err := time.Parse(time.DateOnly, v)
		if err != nil {
			t.Fatal(err)
		}
		return d
	}
	for _, c := range []struct{ cycle, day, want string }{
		{"W", "2026-11-30", "202649"}, // 월요일
		{"W", "2026-12-06", "202649"}, // 그 주 일요일
		{"W", "2024-12-29", "202452"},
		{"W", "2024-12-30", "202501"}, // 앞 해 12월에 시작하는 1주
		{"W", "2021-01-03", "202053"}, // 53주가 있는 해
		{"W", "2021-01-04", "202101"},
		{"M", "2026-11-30", "202611"},
	} {
		if got, err := s.Period(c.cycle, day(c.day)); err != nil || got != c.want {
			t.Errorf("%s %s = %q, %v, want %s", c.cycle, c.day, got, err, c.want)
		}
	}
	for _, cycle := range []string{"D", "Q", "A"} {
		if _, err := s.Period(cycle, day("2026-11-30")); err == nil {
			t.Errorf("%s: want error", cycle)
		}
	}
}

func TestLastPageAndCheck(t *testing.T) {
	s := New("", nil)
	ok := `{"SttsApiTblData":[{"head":[{"list_total_count":2500},{"RESULT":{"CODE":"INFO-000","MESSAGE":"ok"}}]},{"row":[]}]}`
	if got := s.LastPage([]byte(ok)); got != 3 {
		t.Errorf("LastPage = %d, want 3", got)
	}
	if err := Check([]byte(ok)); err != nil {
		t.Error(err)
	}
	for _, body := range []string{`{"RESULT":{"CODE":"ERROR-290","MESSAGE":"m"}}`,
		`{"SttsApiTblData":[{"head":[{"RESULT":{"CODE":"ERROR-290","MESSAGE":"m"}}]}]}`} {
		var apiErr *source.APIError
		if err := Check([]byte(body)); !errors.As(err, &apiErr) || apiErr.Code != "ERROR-290" || apiErr.NoData {
			t.Errorf("err = %v", err)
		}
		if got := s.LastPage([]byte(body)); got != 1 {
			t.Errorf("LastPage = %d, want 1", got)
		}
	}
	if err := Check([]byte(`{"RESULT":{"CODE":"INFO-200","MESSAGE":"m"}}`)); !source.NoData(err) {
		t.Errorf("err = %v, want no data", err)
	}
	for _, bad := range []string{`<html>`, `{}`} {
		if Check([]byte(bad)) == nil || s.LastPage([]byte(bad)) != 1 {
			t.Errorf("%s: want error and page 1", bad)
		}
	}
}

func TestFetchNeedsKeyAndCodes(t *testing.T) {
	_, err := New("", fetch.New(0)).Fetch(t.Context(), weekly())
	var keyErr *source.KeyError
	if !errors.As(err, &keyErr) || keyErr.EnvName != "REB_API_KEY" {
		t.Errorf("err = %v", err)
	}
	for _, classes := range [][]string{nil, {"50001", "50008"}} {
		req := weekly()
		req.Indicator.Classes = classes
		if _, err := New("fake", fetch.New(0)).Fetch(t.Context(), req); err == nil {
			t.Errorf("classes %v: want error", classes)
		}
	}
}
